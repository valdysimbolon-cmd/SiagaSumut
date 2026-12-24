import unittest

from app.chatbot_safety import build_safety_guidance


class SharedSafetyGuidanceTests(unittest.TestCase):
    def test_two_story_wooden_home_flood_advice_uses_safe_conditional_actions(self):
        answer = build_safety_guidance(
            ["flood"],
            ["during"],
            {"floor_count": 2, "building_material": "kayu"},
        )

        self.assertIn("rumah Anda bertingkat dan berbahan kayu", answer)
        self.assertIn("keluar lebih awal melalui jalur kering yang aman", answer)
        self.assertIn("gunakan lantai atas hanya bila strukturnya masih kokoh", answer)
        self.assertIn("jangan berjalan atau menerobos arus air banjir", answer.casefold())
        self.assertIn("MCB atau sekering hanya jika panel dan jalan menuju panel masih kering", answer)
        self.assertIn("pengikisan pondasi", answer)
        self.assertIn("jangan menunggu aplikasi", answer)

    def test_phase_selection_and_generic_guidance_do_not_invent_routes(self):
        answer = build_safety_guidance(
            ["landslide"],
            ["before", "after"],
            {},
        )

        self.assertIn("Sebelum bencana", answer)
        self.assertIn("Setelah bencana", answer)
        self.assertNotIn("Saat bencana", answer)
        self.assertIn("retakan tanah baru", answer)
        self.assertNotIn("Balige", answer)
        self.assertIn("hubungi petugas setempat", answer)

    def test_unspecified_phase_defaults_to_complete_general_guide(self):
        answer = build_safety_guidance(["flood"], [], {})

        self.assertIn("Sebelum bencana", answer)
        self.assertIn("Saat bencana", answer)
        self.assertIn("Setelah bencana", answer)


if __name__ == "__main__":
    unittest.main()
