import unittest
from datetime import datetime, timezone
from types import SimpleNamespace
from unittest.mock import Mock
from uuid import uuid4

from fastapi import HTTPException
from pydantic import ValidationError

from app.routers.zapisniky import trip_location, validate_window
from app.schemas import MapPoint, ZapisnikCreate


class TripTests(unittest.TestCase):
    def setUp(self):
        self.start = datetime(2026, 12, 19, 8, tzinfo=timezone.utc)
        self.end = datetime(2026, 12, 20, 6, tzinfo=timezone.utc)
        self.user = SimpleNamespace(id=uuid4())
        self.trip = ZapisnikCreate(nazev="Weekend", cas_od=self.start, cas_do=self.end,
                                   location=MapPoint(gps_lat=49, gps_lon=14, nazev="Test"))

    def test_weekend(self):
        for time in (self.start, self.end, self.end.replace(hour=1)):
            validate_window(self.start, self.end, [SimpleNamespace(cas_pozorovani=time)])
        for time in (self.start.replace(hour=7), self.end.replace(hour=7)):
            with self.assertRaises(HTTPException):
                validate_window(self.start, self.end, [SimpleNamespace(cas_pozorovani=time)])
        with self.assertRaises(HTTPException):
            validate_window(self.end, self.start, [])

    def test_private_point(self):
        db = Mock()
        point = trip_location(db, self.trip, self.user)
        self.assertEqual(point.owner_id, self.user.id)
        self.assertEqual(point.gps_lat, 49)
        self.trip.location = None
        self.trip.lokalita_id = uuid4()
        db.get.return_value = point
        with self.assertRaises(HTTPException):
            trip_location(db, self.trip, SimpleNamespace(id=uuid4()))
        self.assertIs(trip_location(db, self.trip, self.user), point)

    def test_invalid_point(self):
        with self.assertRaises(ValidationError):
            MapPoint(gps_lat=91, gps_lon=14, nazev="Test")
