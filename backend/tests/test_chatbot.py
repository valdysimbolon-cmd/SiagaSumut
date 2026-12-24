import unittest

from app.chatbot import classify_question, personal_context_from_history, resolve_location


class ChatbotLocationTests(unittest.TestCase):
    def test_balige_resolves_to_toba_from_question(self):
        result = resolve_location(
            "saya tinggal di balige skrg, bagaimana kondisi sekarang?",
        )

        self.assertEqual(result["status"], "found")
        self.assertEqual(result["location"]["region_code"], "1206")
        self.assertEqual(result["location"]["region_name"], "Kab. Toba")
        self.assertEqual(result["location"]["matched_place"], "Balige")
        self.assertEqual(result["location"]["place_level"], "kecamatan")

    def test_village_maps_to_its_kecamatan_and_parent_county(self):
        result = resolve_location("Bagaimana risiko di Kelurahan Balige I?")

        self.assertEqual(result["status"], "found")
        self.assertEqual(result["location"]["matched_place"], "Balige I")
        self.assertEqual(result["location"]["place_level"], "desa")
        self.assertEqual(result["location"]["region_code"], "1206")
        self.assertIn("Kecamatan Balige", result["location"]["parent_name"])

    def test_all_33_county_and_city_names_resolve_from_local_region_data(self):
        from app.chatbot import _region_directory

        regions = _region_directory()
        self.assertEqual(len(regions), 33)
        for region in regions:
            with self.subTest(region=region["name"]):
                result = resolve_location(region["name"])
                self.assertEqual(result["status"], "found")
                self.assertEqual(result["location"]["region_code"], region["code"])

    def test_all_supported_kecamatan_and_village_names_are_indexed(self):
        from app.chatbot import _location_alias_index

        candidates = [
            item
            for records in _location_alias_index().values()
            for item in records
            if item["kind"] == "place"
        ]
        kecamatan = {
            item["administrative_code"]
            for item in candidates
            if item["place_level"] == "kecamatan"
        }
        villages = {
            item["administrative_code"]
            for item in candidates
            if item["place_level"] == "desa"
        }

        self.assertEqual(len(kecamatan), 455)
        self.assertEqual(len(villages), 6108)

    def test_ambiguous_village_asks_for_parent_county(self):
        result = resolve_location("Saya tinggal di Pardomuan, bagaimana kondisi saya?")

        self.assertEqual(result["status"], "ambiguous")
        self.assertGreater(len(result["candidates"]), 1)
        self.assertTrue(all(item["parent_name"] for item in result["candidates"]))

    def test_unknown_typo_suggests_a_matching_place_without_guessing(self):
        result = resolve_location("Saya tinggal di Baligge, bagaimana kondisi?")

        self.assertEqual(result["status"], "not_found")
        self.assertTrue(any(item["matched_place"] == "Balige" for item in result["candidates"]))

    def test_follow_up_uses_latest_explicit_user_location_from_history(self):
        result = resolve_location(
            "kalau longsornya bagaimana?",
            history=[
                {"role": "user", "content": "Bagaimana kondisi Balige sekarang?"},
                {"role": "assistant", "content": "Kab. Toba berstatus live."},
            ],
        )

        self.assertEqual(result["status"], "found")
        self.assertEqual(result["location"]["region_code"], "1206")
        self.assertEqual(result["location"]["matched_place"], "Balige")

    def test_explicit_comparison_preserves_both_county_contexts(self):
        result = resolve_location("Bandingkan Balige dengan Kota Medan.")

        self.assertEqual(result["status"], "found")
        self.assertEqual(
            {item["region_code"] for item in result["regions"]},
            {"1206", "1275"},
        )

    def test_missing_location_is_not_guessed_from_a_default(self):
        result = resolve_location("Apa yang harus disiapkan?")

        self.assertEqual(result["status"], "not_found")
        self.assertIsNone(result["location"])

    def test_common_sumut_region_abbreviations_resolve_to_full_names(self):
        aliases = {
            "Taput": ("1205", "Kab. Tapanuli Utara"),
            "Tapsel": ("1203", "Kab. Tapanuli Selatan"),
            "Tapteng": ("1204", "Kab. Tapanuli Tengah"),
            "Sergai": ("1218", "Kab. Serdang Bedagai"),
            "Delser": ("1212", "Kab. Deli Serdang"),
            "Madina": ("1202", "Kab. Mandailing Natal"),
            "Palas": ("1221", "Kab. Padang Lawas"),
            "Paluta": ("1220", "Kab. Padang Lawas Utara"),
            "Labura": ("1223", "Kab. Labuhanbatu Utara"),
            "Labusel": ("1222", "Kab. Labuhanbatu Selatan"),
            "Humbahas": ("1215", "Kab. Humbang Hasundutan"),
            "Tobasa": ("1206", "Kab. Toba"),
            "Batubara": ("1219", "Kab. Batu Bara"),
        }
        for alias, (code, name) in aliases.items():
            with self.subTest(alias=alias):
                result = resolve_location(f"Bagaimana risiko banjir di {alias}?")
                self.assertEqual(result["status"], "found")
                self.assertEqual(result["location"]["region_code"], code)
                self.assertEqual(result["location"]["region_name"], name)


class ChatbotIntentTests(unittest.TestCase):
    EXACT_COMBINED_QUESTION = (
        "saya tinggal di balige skrg, di sebuah rumah 2 lantai berbahan kayu, "
        "bagaimana kondisi balige sekarang, dan jika terjadi banjir secara tiba tiba, "
        "apa yg harus saya lakukan"
    )

    def test_combined_question_captures_conditions_safety_and_explicit_context(self):
        intent = classify_question(self.EXACT_COMBINED_QUESTION, "flood")

        self.assertEqual(intent["hazards"], ["flood", "landslide"])
        self.assertTrue(intent["requests_conditions"])
        self.assertTrue(intent["requests_guidance"])
        self.assertEqual(intent["guidance_hazards"], ["flood"])
        self.assertIn("during", intent["guide_phases"])
        self.assertFalse(intent["emergency"])
        self.assertEqual(intent["personal_context"]["floor_count"], 2)
        self.assertEqual(intent["personal_context"]["building_material"], "kayu")

    def test_specific_hazard_follow_up_and_short_horizons(self):
        follow_up = classify_question("kalau longsornya bagaimana?")
        flood_only = classify_question("Bagaimana kondisi banjir sekarang?")
        forecast = classify_question("Buat tabel banjir dan longsor hari ini, besok, dan lusa.")

        self.assertEqual(follow_up["hazards"], ["landslide"])
        self.assertTrue(follow_up["requests_conditions"])
        self.assertEqual(flood_only["hazards"], ["flood"])
        self.assertEqual(forecast["hazards"], ["flood", "landslide"])
        self.assertEqual(forecast["forecast_offsets"], [0, 1, 2])
        self.assertTrue(forecast["table_requested"])

    def test_chart_comparison_highest_risk_and_evacuation_intents(self):
        chart = classify_question("Buat grafik skor dan curah hujan Toba 3 hari.")
        comparison = classify_question("Bandingkan risiko Toba vs Samosir.")
        highest = classify_question("Wilayah dengan risiko banjir tertinggi hari ini?")
        evacuation = classify_question("Di mana titik evakuasi resmi terdekat?")

        self.assertTrue(chart["chart_requested"])
        self.assertEqual(chart["forecast_offsets"], [0, 1, 2])
        self.assertTrue(comparison["comparison"])
        self.assertTrue(highest["highest_risk"])
        self.assertTrue(evacuation["evacuation"])

    def test_direct_danger_is_urgent_but_hypothetical_is_not(self):
        urgent = classify_question("Air naik cepat dan saya terjebak banjir!")
        hypothetical = classify_question("Jika terjadi banjir tiba-tiba, apa yang harus saya lakukan?")

        self.assertTrue(urgent["emergency"])
        self.assertFalse(hypothetical["emergency"])
        self.assertTrue(hypothetical["requests_guidance"])

    def test_out_of_scope_question_is_identified(self):
        intent = classify_question("Siapa yang memenangkan pertandingan sepak bola tadi malam?")

        self.assertTrue(intent["out_of_scope"])

    def test_free_questions_keep_their_intent_instead_of_forcing_a_risk_snapshot(self):
        trigger = classify_question(
            "apa saja kejadian yg bisa menaikkan resiko banjir di sibolga",
            "flood",
        )
        definition = classify_question("Apa arti istilah banjir bandang?", "flood")
        preparation = classify_question("Apa saja yang perlu disiapkan di tas darurat?", "flood")
        condition = classify_question("Bagaimana kondisi Sibolga sekarang?", "flood")
        percentage = classify_question(
            "berapa kemungkinan banjir di taput saat ini, dalam bentuk presentase"
        )
        general_explanation = classify_question("Secara umum, apa arti level risiko?")

        self.assertTrue(trigger["trigger_question"])
        self.assertFalse(trigger["requests_risk_snapshot"])
        self.assertFalse(definition["requests_risk_snapshot"])
        self.assertTrue(preparation["requests_guidance"])
        self.assertEqual(preparation["guide_phases"], ["before"])
        self.assertTrue(condition["requests_risk_snapshot"])
        self.assertTrue(percentage["requests_risk_snapshot"])
        self.assertFalse(percentage["requests_guidance"])
        self.assertFalse(general_explanation["requests_guidance"])

    def test_short_follow_up_inherits_hazard_and_user_personal_context(self):
        history = [
            {
                "role": "user",
                "content": "Saya tinggal di Sibolga di rumah 2 lantai berbahan kayu, bagaimana risiko longsor?",
            },
            {"role": "assistant", "content": "Saya sudah melihat konteks wilayahnya."},
        ]

        intent = classify_question("terus saya harus apa?", history=history)
        personal_context = personal_context_from_history(
            "terus saya harus apa?",
            history,
        )

        self.assertEqual(intent["hazards"], ["landslide"])
        self.assertTrue(intent["requests_guidance"])
        self.assertEqual(personal_context["floor_count"], 2)
        self.assertEqual(personal_context["building_material"], "kayu")


if __name__ == "__main__":
    unittest.main()
