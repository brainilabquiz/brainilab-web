import unittest
from validation import parse_session


class ValidationTests(unittest.TestCase):
    def test_strips_fields(self):
        self.assertEqual(parse_session([' Studio ', '25 '], 2), ('Studio', 25))

    def test_accepts_zero_and_upper_boundary(self):
        self.assertEqual(parse_session(['Library', '0'], 3), ('Library', 0))
        self.assertEqual(parse_session(['Library', '1440'], 3), ('Library', 1440))

    def test_rejects_missing_duration(self):
        with self.assertRaisesRegex(ValueError, 'line 7'):
            parse_session(['Library', ''], 7)

    def test_rejects_wrong_number_of_fields(self):
        with self.assertRaisesRegex(ValueError, 'expected two fields'):
            parse_session(['Library', '10', 'extra'], 8)
