"""Unit tests for search normalization and club-day boundaries."""

from datetime import UTC, datetime

from app.main import club_day_bounds_utc
from app.text import normalize_for_search


class TestNormalizeForSearch:
    def test_strips_greek_accents_and_lowercases(self):
        assert normalize_for_search("Γιώργος Κρυπωτός") == "γιωργοσ κρυπωτοσ"

    def test_final_sigma_matches_medial_sigma(self):
        assert normalize_for_search("Νίκος") == normalize_for_search("ΝΙΚΟΣ")

    def test_dialytika(self):
        assert normalize_for_search("Ϊωάννα") == "ιωαννα"

    def test_latin_and_whitespace(self):
        assert normalize_for_search("  José   Müller ") == "jose muller"


class TestClubDayBounds:
    def test_after_midnight_athens_is_next_day(self):
        # 22:30 UTC on 1 July is 01:30 on 2 July in Athens (UTC+3, summer time)
        start, end, local_date = club_day_bounds_utc(datetime(2026, 7, 1, 22, 30, tzinfo=UTC))
        assert local_date == "2026-07-02"
        assert start == datetime(2026, 7, 1, 21, 0)
        assert end == datetime(2026, 7, 2, 21, 0)

    def test_winter_offset(self):
        # Athens is UTC+2 in winter
        start, end, local_date = club_day_bounds_utc(datetime(2026, 12, 6, 10, 0, tzinfo=UTC))
        assert local_date == "2026-12-06"
        assert start == datetime(2026, 12, 5, 22, 0)
        assert end == datetime(2026, 12, 6, 22, 0)
