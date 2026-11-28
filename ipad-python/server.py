#!/usr/bin/env python3
"""
IPL Player Auction Live — Standalone iPad Python CodePad Server
100% Python Standard Library (Zero pip dependencies)

Features:
  - NO Timer & NO Auto-Sell: Only the Auctioneer sells a player with a button
  - NO AI Bots: Only real human bidders who join with their Name
  - NO Team/Franchise Names: Bidders are identified purely by Name + Bought Player Lists
  - Auctioneer can choose who comes next (from pool or custom on-the-spot player)
  - Stop Auction -> Post-Auction Trading Phase (player-for-player, multi-player, or cash trades)
  - Custom Bid Jumps (+25L, +1Cr, +2Cr, or custom Cr/L in 25L increments)
  - Custom JSON / CSV Player Pool upload + Weighted Stars-Later Randomizer
  - Public Live Purses (from Rs. 120 Cr) & Bought Player Lists for everyone
  - Host Presence Lock & Auto-Save (auction_save.json)
  - Bulletproof iPad CodePad networking (SO_REUSEADDR, auto port fallback, safe socket writes)

Run in iPad Python CodePad:
  Open server.py and tap Run (all 4 files must be in the same folder).
"""

from http.server import ThreadingHTTPServer, BaseHTTPRequestHandler
import csv
import io
import json
import os
import random
import socket
import sys
import threading
import time
from urllib.parse import urlparse, parse_qs

DEFAULT_PORT = int(os.environ.get("PORT", "8000"))


def resolve_base_dir():
    """Find the folder containing index.html, even inside iPad CodePad exec() sandboxes."""
    candidates = []
    if "__file__" in globals():
        try:
            candidates.append(os.path.dirname(os.path.abspath(__file__)))
        except Exception:
            pass
    try:
        candidates.append(os.getcwd())
    except Exception:
        pass
    try:
        candidates.append(os.path.join(os.getcwd(), "ipad-python"))
    except Exception:
        pass
    for folder in candidates:
        if folder and os.path.isfile(os.path.join(folder, "index.html")):
            return folder
    return candidates[0] if candidates else "."


BASE_DIR = resolve_base_dir()
SAVE_FILE = os.path.join(BASE_DIR, "auction_save.json")

STARTING_PURSE = 120.00   # Rs. 120.00 Cr
BASE_PRICE = 0.50         # Rs. 50 Lakhs
BID_INCREMENT = 0.25      # Rs. 25 Lakhs
HOST_TIMEOUT_SECONDS = 4.0
ROOM_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"

# Subtle accent palette assigned purely for visual distinction between bidder names
BIDDER_COLORS = [
    "#F5C451", "#38BDF8", "#4ADE80", "#FB923C",
    "#A78BFA", "#F472B6", "#2DD4BF", "#FACC15",
    "#60A5FA", "#F87171", "#34D399", "#C084FC",
]

DEFAULT_PLAYERS = [
    {"id": "p-01", "name": "Rohit Sharma", "country": "India", "overseas": False, "role": "Batsman", "matches": 257, "runs": 6628, "strikeRate": 131.1, "wickets": 15, "economy": 8.02, "rating": 94, "isStar": True, "basePrice": 0.50, "specialty": "Explosive Opener & Championship Captain"},
    {"id": "p-02", "name": "Suryakumar Yadav", "country": "India", "overseas": False, "role": "Batsman", "matches": 150, "runs": 3594, "strikeRate": 145.3, "wickets": 0, "economy": 0.0, "rating": 95, "isStar": True, "basePrice": 0.50, "specialty": "360-Degree Middle-Order Enforcer"},
    {"id": "p-03", "name": "Tilak Varma", "country": "India", "overseas": False, "role": "Batsman", "matches": 38, "runs": 1156, "strikeRate": 146.3, "wickets": 0, "economy": 0.0, "rating": 89, "isStar": True, "basePrice": 0.50, "specialty": "Left-Hand Middle-Order Stabilizer"},
    {"id": "p-04", "name": "Sherfane Rutherford", "country": "West Indies", "overseas": True, "role": "Batsman", "matches": 10, "runs": 106, "strikeRate": 102.9, "wickets": 1, "economy": 8.75, "rating": 83, "isStar": False, "basePrice": 0.50, "specialty": "Power-Hitting Left-Hand Finisher"},
    {"id": "p-05", "name": "Quinton de Kock", "country": "South Africa", "overseas": True, "role": "Batsman", "matches": 107, "runs": 3157, "strikeRate": 134.2, "wickets": 0, "economy": 0.0, "rating": 89, "isStar": True, "basePrice": 0.50, "specialty": "Aggressive Wicketkeeper Opener"},
    {"id": "p-06", "name": "Rajat Patidar", "country": "India", "overseas": False, "role": "Batsman", "matches": 27, "runs": 799, "strikeRate": 158.8, "wickets": 0, "economy": 0.0, "rating": 87, "isStar": False, "basePrice": 0.50, "specialty": "Spin-Destroying Middle-Order Batter"},
    {"id": "p-07", "name": "Virat Kohli", "country": "India", "overseas": False, "role": "Batsman", "matches": 252, "runs": 8004, "strikeRate": 132.0, "wickets": 4, "economy": 8.8, "rating": 96, "isStar": True, "basePrice": 0.50, "specialty": "Top-Order Anchor & Chase Master"},
    {"id": "p-08", "name": "Phil Salt", "country": "England", "overseas": True, "role": "Batsman", "matches": 21, "runs": 653, "strikeRate": 175.5, "wickets": 0, "economy": 0.0, "rating": 90, "isStar": True, "basePrice": 0.50, "specialty": "Ultra-Aggressive Keeper-Opener"},
    {"id": "p-09", "name": "Tim David", "country": "Australia", "overseas": True, "role": "Batsman", "matches": 38, "runs": 659, "strikeRate": 170.3, "wickets": 0, "economy": 0.0, "rating": 88, "isStar": True, "basePrice": 0.50, "specialty": "Heavy Death-Overs Six Hitter"},
    {"id": "p-10", "name": "Romario Shepherd", "country": "West Indies", "overseas": True, "role": "All-Rounder", "matches": 10, "runs": 115, "strikeRate": 182.5, "wickets": 4, "economy": 11.4, "rating": 84, "isStar": False, "basePrice": 0.50, "specialty": "Explosive Lower-Order Seam All-Rounder"},
    {"id": "p-11", "name": "Cameron Green", "country": "Australia", "overseas": True, "role": "All-Rounder", "matches": 29, "runs": 707, "strikeRate": 153.7, "wickets": 16, "economy": 9.07, "rating": 90, "isStar": True, "basePrice": 0.50, "specialty": "6ft 6in Top-Order Pace All-Rounder"},
    {"id": "p-12", "name": "Rinku Singh", "country": "India", "overseas": False, "role": "Batsman", "matches": 45, "runs": 893, "strikeRate": 143.3, "wickets": 0, "economy": 0.0, "rating": 89, "isStar": True, "basePrice": 0.50, "specialty": "Clutch Death-Overs Finisher"},
    {"id": "p-13", "name": "Finn Allen", "country": "New Zealand", "overseas": True, "role": "Batsman", "matches": 120, "runs": 3340, "strikeRate": 169.4, "wickets": 0, "economy": 0.0, "rating": 84, "isStar": False, "basePrice": 0.50, "specialty": "Fearless Powerplay Striker"},
    {"id": "p-14", "name": "Mitchell Marsh", "country": "Australia", "overseas": True, "role": "All-Rounder", "matches": 42, "runs": 665, "strikeRate": 130.0, "wickets": 37, "economy": 8.52, "rating": 88, "isStar": True, "basePrice": 0.50, "specialty": "Australian T20 Skipper & Heavy Striker"},
    {"id": "p-15", "name": "Aiden Markram", "country": "South Africa", "overseas": True, "role": "Batsman", "matches": 44, "runs": 995, "strikeRate": 129.7, "wickets": 2, "economy": 8.6, "rating": 87, "isStar": False, "basePrice": 0.50, "specialty": "Composed Middle-Order Leader & Off-Spin"},
    {"id": "p-16", "name": "Shreyas Iyer", "country": "India", "overseas": False, "role": "Batsman", "matches": 115, "runs": 3127, "strikeRate": 127.5, "wickets": 0, "economy": 0.0, "rating": 90, "isStar": True, "basePrice": 0.50, "specialty": "Title-Winning Captain & Spin Player"},
    {"id": "p-17", "name": "Priyansh Arya", "country": "India", "overseas": False, "role": "Batsman", "matches": 18, "runs": 575, "strikeRate": 166.2, "wickets": 0, "economy": 0.0, "rating": 79, "isStar": False, "basePrice": 0.50, "specialty": "Uncapped Left-Hand Six-Hitting Opener"},
    {"id": "p-18", "name": "Prabhsimran Singh", "country": "India", "overseas": False, "role": "Batsman", "matches": 34, "runs": 756, "strikeRate": 146.2, "wickets": 0, "economy": 0.0, "rating": 83, "isStar": False, "basePrice": 0.50, "specialty": "Aggressive Wicketkeeper Powerplay Opener"},
    {"id": "p-19", "name": "Marcus Stoinis", "country": "Australia", "overseas": True, "role": "All-Rounder", "matches": 96, "runs": 1866, "strikeRate": 142.0, "wickets": 43, "economy": 9.5, "rating": 89, "isStar": True, "basePrice": 0.50, "specialty": "Heavy-Ball Seam & Power Middle-Order"},
    {"id": "p-20", "name": "Shubman Gill", "country": "India", "overseas": False, "role": "Batsman", "matches": 103, "runs": 3216, "strikeRate": 135.7, "wickets": 0, "economy": 0.0, "rating": 93, "isStar": True, "basePrice": 0.50, "specialty": "Classical Opener & Franchise Leader"},
    {"id": "p-21", "name": "Sai Sudharsan", "country": "India", "overseas": False, "role": "Batsman", "matches": 25, "runs": 1034, "strikeRate": 139.2, "wickets": 0, "economy": 0.0, "rating": 87, "isStar": False, "basePrice": 0.50, "specialty": "High-Average Left-Hand Top Order"},
    {"id": "p-22", "name": "Jos Buttler", "country": "England", "overseas": True, "role": "Batsman", "matches": 107, "runs": 3582, "strikeRate": 147.5, "wickets": 0, "economy": 0.0, "rating": 94, "isStar": True, "basePrice": 0.50, "specialty": "Wicketkeeper & Powerplay Century Maker"},
    {"id": "p-23", "name": "Riyan Parag", "country": "India", "overseas": False, "role": "All-Rounder", "matches": 70, "runs": 1173, "strikeRate": 135.1, "wickets": 4, "economy": 9.8, "rating": 86, "isStar": False, "basePrice": 0.50, "specialty": "Dynamic #4 Batter & Handy Spin"},
    {"id": "p-24", "name": "Yashasvi Jaiswal", "country": "India", "overseas": False, "role": "Batsman", "matches": 52, "runs": 1607, "strikeRate": 150.6, "wickets": 0, "economy": 0.0, "rating": 93, "isStar": True, "basePrice": 0.50, "specialty": "Fearless Left-Hand Opener"},
    {"id": "p-25", "name": "Vaibhav Sooryavanshi", "country": "India", "overseas": False, "role": "Batsman", "matches": 6, "runs": 145, "strikeRate": 158.0, "wickets": 0, "economy": 0.0, "rating": 76, "isStar": False, "basePrice": 0.50, "specialty": "Prodigy Teen Left-Hand Opening Batter"},
    {"id": "p-26", "name": "Dhruv Jurel", "country": "India", "overseas": False, "role": "Batsman", "matches": 27, "runs": 347, "strikeRate": 151.5, "wickets": 0, "economy": 0.0, "rating": 84, "isStar": False, "basePrice": 0.50, "specialty": "Composed Wicketkeeper-Finisher"},
    {"id": "p-27", "name": "Nandre Burger", "country": "South Africa", "overseas": True, "role": "Bowler", "matches": 6, "runs": 0, "strikeRate": 0.0, "wickets": 7, "economy": 8.52, "rating": 83, "isStar": False, "basePrice": 0.50, "specialty": "148kph Left-Arm Bounce & Seam"},
    {"id": "p-28", "name": "Ravindra Jadeja", "country": "India", "overseas": False, "role": "All-Rounder", "matches": 240, "runs": 2959, "strikeRate": 129.7, "wickets": 160, "economy": 7.62, "rating": 93, "isStar": True, "basePrice": 0.50, "specialty": "3D Legend - Left-Arm Spin & Finisher"},
    {"id": "p-29", "name": "Ravi Bishnoi", "country": "India", "overseas": False, "role": "Bowler", "matches": 66, "runs": 34, "strikeRate": 69.4, "wickets": 63, "economy": 7.81, "rating": 87, "isStar": False, "basePrice": 0.50, "specialty": "Rapid Googly Leg-Spinner"},
    {"id": "p-30", "name": "Jofra Archer", "country": "England", "overseas": True, "role": "Bowler", "matches": 40, "runs": 199, "strikeRate": 155.5, "wickets": 48, "economy": 7.44, "rating": 90, "isStar": True, "basePrice": 0.50, "specialty": "152kph Thunderbolts & Heavy Bouncer"},
    {"id": "p-31", "name": "Mohammed Shami", "country": "India", "overseas": False, "role": "Bowler", "matches": 110, "runs": 74, "strikeRate": 84.1, "wickets": 127, "economy": 8.44, "rating": 91, "isStar": True, "basePrice": 0.50, "specialty": "Pinpoint Seam & Powerplay Strike Bowler"},
    {"id": "p-32", "name": "Shimron Hetmyer", "country": "West Indies", "overseas": True, "role": "Batsman", "matches": 72, "runs": 1243, "strikeRate": 153.1, "wickets": 0, "economy": 0.0, "rating": 86, "isStar": False, "basePrice": 0.50, "specialty": "Left-Hand Lower-Order Finisher"},
    {"id": "p-33", "name": "Sam Curran", "country": "England", "overseas": True, "role": "All-Rounder", "matches": 59, "runs": 883, "strikeRate": 136.5, "wickets": 58, "economy": 9.65, "rating": 89, "isStar": True, "basePrice": 0.50, "specialty": "Left-Arm Swing & Tactical Death Bowler"},
    {"id": "p-34", "name": "Axar Patel", "country": "India", "overseas": False, "role": "All-Rounder", "matches": 150, "runs": 1653, "strikeRate": 130.9, "wickets": 123, "economy": 7.28, "rating": 92, "isStar": True, "basePrice": 0.50, "specialty": "Economical Left-Arm Spinner & Floater"},
    {"id": "p-35", "name": "KL Rahul", "country": "India", "overseas": False, "role": "Batsman", "matches": 132, "runs": 4683, "strikeRate": 134.6, "wickets": 0, "economy": 0.0, "rating": 91, "isStar": True, "basePrice": 0.50, "specialty": "Versatile Wicketkeeper-Batter"},
    {"id": "p-36", "name": "Prithvi Shaw", "country": "India", "overseas": False, "role": "Batsman", "matches": 79, "runs": 1892, "strikeRate": 147.5, "wickets": 0, "economy": 0.0, "rating": 82, "isStar": False, "basePrice": 0.50, "specialty": "Fast-Starting Powerplay Opener"},
    {"id": "p-37", "name": "Ashutosh Sharma", "country": "India", "overseas": False, "role": "Batsman", "matches": 11, "runs": 189, "strikeRate": 167.3, "wickets": 0, "economy": 0.0, "rating": 82, "isStar": False, "basePrice": 0.50, "specialty": "Uncapped Death-Overs Impact Striker"},
    {"id": "p-38", "name": "David Miller", "country": "South Africa", "overseas": True, "role": "Batsman", "matches": 130, "runs": 2924, "strikeRate": 139.2, "wickets": 0, "economy": 0.0, "rating": 87, "isStar": False, "basePrice": 0.50, "specialty": "Killer Miller - Clutch Left-Hand Finisher"},
    {"id": "p-39", "name": "Lungi Ngidi", "country": "South Africa", "overseas": True, "role": "Bowler", "matches": 14, "runs": 0, "strikeRate": 0.0, "wickets": 25, "economy": 8.3, "rating": 83, "isStar": False, "basePrice": 0.50, "specialty": "Tall Seam Bowler & Slower-Ball Specialist"},
    {"id": "p-40", "name": "Rishabh Pant", "country": "India", "overseas": False, "role": "Batsman", "matches": 111, "runs": 3284, "strikeRate": 148.9, "wickets": 0, "economy": 0.0, "rating": 93, "isStar": True, "basePrice": 0.50, "specialty": "Wicketkeeper-Captain & X-Factor Finisher"},
    {"id": "p-41", "name": "Ben Duckett", "country": "England", "overseas": True, "role": "Batsman", "matches": 195, "runs": 4860, "strikeRate": 141.2, "wickets": 0, "economy": 0.0, "rating": 85, "isStar": False, "basePrice": 0.50, "specialty": "Busy Left-Hand Sweep & Top-Order Striker"},
    {"id": "p-42", "name": "Mitchell Starc", "country": "Australia", "overseas": True, "role": "Bowler", "matches": 41, "runs": 105, "strikeRate": 97.2, "wickets": 51, "economy": 8.21, "rating": 93, "isStar": True, "basePrice": 0.50, "specialty": "150kph Left-Arm Swing & Knockout Ace"},
    {"id": "p-43", "name": "Kuldeep Yadav", "country": "India", "overseas": False, "role": "Bowler", "matches": 84, "runs": 183, "strikeRate": 88.4, "wickets": 87, "economy": 8.27, "rating": 92, "isStar": True, "basePrice": 0.50, "specialty": "Left-Arm Wrist-Spin Middle-Overs Enforcer"},
    {"id": "p-44", "name": "Pat Cummins", "country": "Australia", "overseas": True, "role": "Bowler", "matches": 58, "runs": 515, "strikeRate": 147.6, "wickets": 63, "economy": 8.75, "rating": 93, "isStar": True, "basePrice": 0.50, "specialty": "World-Champion Captain & Hit-the-Deck Seamer"},
    {"id": "p-45", "name": "Abhishek Sharma", "country": "India", "overseas": False, "role": "All-Rounder", "matches": 63, "runs": 1377, "strikeRate": 155.2, "wickets": 11, "economy": 8.4, "rating": 90, "isStar": True, "basePrice": 0.50, "specialty": "Powerplay Six-Hitting Opener & Spin"},
    {"id": "p-46", "name": "Ishan Kishan", "country": "India", "overseas": False, "role": "Batsman", "matches": 105, "runs": 2644, "strikeRate": 135.9, "wickets": 0, "economy": 0.0, "rating": 87, "isStar": False, "basePrice": 0.50, "specialty": "Pocket-Dynamo Wicketkeeper Opener"},
    {"id": "p-47", "name": "Heinrich Klaasen", "country": "South Africa", "overseas": True, "role": "Batsman", "matches": 35, "runs": 993, "strikeRate": 168.3, "wickets": 0, "economy": 0.0, "rating": 95, "isStar": True, "basePrice": 0.50, "specialty": "Wicketkeeper & Spin Demolition Specialist"},
    {"id": "p-48", "name": "Nitish Kumar Reddy", "country": "India", "overseas": False, "role": "All-Rounder", "matches": 13, "runs": 303, "strikeRate": 142.9, "wickets": 3, "economy": 11.6, "rating": 86, "isStar": False, "basePrice": 0.50, "specialty": "Emerging Indian Seam-Bowling All-Rounder"},
    {"id": "p-49", "name": "T. Natarajan", "country": "India", "overseas": False, "role": "Bowler", "matches": 61, "runs": 3, "strikeRate": 60.0, "wickets": 67, "economy": 8.84, "rating": 86, "isStar": False, "basePrice": 0.50, "specialty": "Left-Arm Death-Overs Yorker Machine"},
    {"id": "p-50", "name": "Travis Head", "country": "Australia", "overseas": True, "role": "Batsman", "matches": 25, "runs": 772, "strikeRate": 173.9, "wickets": 2, "economy": 9.1, "rating": 94, "isStar": True, "basePrice": 0.50, "specialty": "Powerplay Destroyer (LHB)"},
    {"id": "p-51", "name": "Harshal Patel", "country": "India", "overseas": False, "role": "Bowler", "matches": 106, "runs": 255, "strikeRate": 127.5, "wickets": 135, "economy": 8.74, "rating": 86, "isStar": False, "basePrice": 0.50, "specialty": "Two-Time Purple Cap Dipping Slower-Ball Ace"},
    {"id": "p-52", "name": "Jack Edwards", "country": "Australia", "overseas": True, "role": "All-Rounder", "matches": 52, "runs": 780, "strikeRate": 129.5, "wickets": 36, "economy": 8.42, "rating": 77, "isStar": False, "basePrice": 0.50, "specialty": "Tall BBL Seam-Bowling All-Rounder"},
    {"id": "p-53", "name": "Ruturaj Gaikwad", "country": "India", "overseas": False, "role": "Batsman", "matches": 66, "runs": 2380, "strikeRate": 136.9, "wickets": 0, "economy": 0.0, "rating": 91, "isStar": True, "basePrice": 0.50, "specialty": "Consistent Orange Cap Opener & Captain"},
    {"id": "p-54", "name": "Sanju Samson", "country": "India", "overseas": False, "role": "Batsman", "matches": 168, "runs": 4419, "strikeRate": 138.9, "wickets": 0, "economy": 0.0, "rating": 92, "isStar": True, "basePrice": 0.50, "specialty": "Wicketkeeper & Elegant #3 Striker"},
    {"id": "p-55", "name": "Urvil Patel", "country": "India", "overseas": False, "role": "Batsman", "matches": 43, "runs": 1092, "strikeRate": 168.4, "wickets": 0, "economy": 0.0, "rating": 78, "isStar": False, "basePrice": 0.50, "specialty": "Record 28-Ball T20 Centurion Keeper"},
    {"id": "p-56", "name": "Shivam Dube", "country": "India", "overseas": False, "role": "All-Rounder", "matches": 65, "runs": 1502, "strikeRate": 146.7, "wickets": 5, "economy": 9.12, "rating": 90, "isStar": True, "basePrice": 0.50, "specialty": "Middle-Overs Spin Destroyer (LHB)"},
    {"id": "p-57", "name": "Kartik Sharma", "country": "India", "overseas": False, "role": "Batsman", "matches": 12, "runs": 318, "strikeRate": 156.2, "wickets": 0, "economy": 0.0, "rating": 75, "isStar": False, "basePrice": 0.50, "specialty": "Uncapped Domestic Power-Hitting Keeper"},
    {"id": "p-58", "name": "Rahul Chahar", "country": "India", "overseas": False, "role": "Bowler", "matches": 78, "runs": 125, "strikeRate": 104.2, "wickets": 75, "economy": 7.72, "rating": 83, "isStar": False, "basePrice": 0.50, "specialty": "Attacking Leg-Spinner & Title Winner"},
    {"id": "p-59", "name": "Liam Livingstone", "country": "England", "overseas": True, "role": "All-Rounder", "matches": 39, "runs": 939, "strikeRate": 162.5, "wickets": 11, "economy": 8.95, "rating": 89, "isStar": True, "basePrice": 0.50, "specialty": "Monster Six-Hitter & Dual Leg/Off Spin"},
    {"id": "p-60", "name": "MS Dhoni", "country": "India", "overseas": False, "role": "Batsman", "matches": 264, "runs": 5243, "strikeRate": 137.5, "wickets": 0, "economy": 0.0, "rating": 92, "isStar": True, "basePrice": 0.50, "specialty": "Iconic Finisher, Keeper & 5x IPL Champion"},
    {"id": "p-61", "name": "Jasprit Bumrah", "country": "India", "overseas": False, "role": "Bowler", "matches": 133, "runs": 69, "strikeRate": 62.7, "wickets": 165, "economy": 7.3, "rating": 96, "isStar": True, "basePrice": 0.50, "specialty": "Generational All-Phase Pace Ace"},
    {"id": "p-62", "name": "Naman Dhir", "country": "India", "overseas": False, "role": "All-Rounder", "matches": 7, "runs": 140, "strikeRate": 177.2, "wickets": 0, "economy": 9.2, "rating": 82, "isStar": False, "basePrice": 0.50, "specialty": "Hard-Hitting Uncapped Middle-Order Finisher"},
    {"id": "p-63", "name": "Ryan Rickelton", "country": "South Africa", "overseas": True, "role": "Batsman", "matches": 98, "runs": 2745, "strikeRate": 142.8, "wickets": 0, "economy": 0.0, "rating": 85, "isStar": False, "basePrice": 0.50, "specialty": "SA20 Leading Scorer & Left-Hand Keeper"},
    {"id": "p-64", "name": "Corbin Bosch", "country": "South Africa", "overseas": True, "role": "All-Rounder", "matches": 78, "runs": 690, "strikeRate": 128.4, "wickets": 58, "economy": 8.35, "rating": 80, "isStar": False, "basePrice": 0.50, "specialty": "142kph Seam-Bowling Utility All-Rounder"},
    {"id": "p-65", "name": "Will Jacks", "country": "England", "overseas": True, "role": "All-Rounder", "matches": 8, "runs": 230, "strikeRate": 175.6, "wickets": 2, "economy": 11.1, "rating": 86, "isStar": False, "basePrice": 0.50, "specialty": "41-Ball Centurion & Handy Off-Break"},
    {"id": "p-66", "name": "Shardul Thakur", "country": "India", "overseas": False, "role": "All-Rounder", "matches": 95, "runs": 307, "strikeRate": 138.9, "wickets": 94, "economy": 9.22, "rating": 84, "isStar": False, "basePrice": 0.50, "specialty": "Partnership-Breaking Seam All-Rounder"},
    {"id": "p-67", "name": "Mitchell Santner", "country": "New Zealand", "overseas": True, "role": "All-Rounder", "matches": 18, "runs": 70, "strikeRate": 109.4, "wickets": 15, "economy": 6.92, "rating": 86, "isStar": False, "basePrice": 0.50, "specialty": "Misery-Inducing Left-Arm Finger Spinner"},
    {"id": "p-68", "name": "Arshdeep Singh", "country": "India", "overseas": False, "role": "Bowler", "matches": 65, "runs": 29, "strikeRate": 65.9, "wickets": 76, "economy": 9.02, "rating": 92, "isStar": True, "basePrice": 0.50, "specialty": "Left-Arm Swing & Death-Overs Yorker King"},
    {"id": "p-69", "name": "Trent Boult", "country": "New Zealand", "overseas": True, "role": "Bowler", "matches": 104, "runs": 83, "strikeRate": 96.5, "wickets": 121, "economy": 8.29, "rating": 92, "isStar": True, "basePrice": 0.50, "specialty": "First-Over Powerplay Wicket-Taker"},
    {"id": "p-70", "name": "Deepak Chahar", "country": "India", "overseas": False, "role": "Bowler", "matches": 81, "runs": 80, "strikeRate": 137.9, "wickets": 77, "economy": 7.98, "rating": 85, "isStar": False, "basePrice": 0.50, "specialty": "Powerplay Swing Specialist"},
    {"id": "p-71", "name": "Keshav Maharaj", "country": "South Africa", "overseas": True, "role": "Bowler", "matches": 2, "runs": 1, "strikeRate": 50.0, "wickets": 2, "economy": 6.5, "rating": 84, "isStar": False, "basePrice": 0.50, "specialty": "Control Left-Arm Orthodox Spinner"},
    {"id": "p-72", "name": "Hardik Pandya", "country": "India", "overseas": False, "role": "All-Rounder", "matches": 137, "runs": 2525, "strikeRate": 145.6, "wickets": 64, "economy": 9.07, "rating": 95, "isStar": True, "basePrice": 0.50, "specialty": "Impact Seam All-Rounder & Captain"},
    {"id": "p-73", "name": "Devdutt Padikkal", "country": "India", "overseas": False, "role": "Batsman", "matches": 64, "runs": 1559, "strikeRate": 123.1, "wickets": 0, "economy": 0.0, "rating": 82, "isStar": False, "basePrice": 0.50, "specialty": "Tall Left-Hand Top-Order Stylist"},
    {"id": "p-74", "name": "Jitesh Sharma", "country": "India", "overseas": False, "role": "Batsman", "matches": 40, "runs": 730, "strikeRate": 151.1, "wickets": 0, "economy": 0.0, "rating": 84, "isStar": False, "basePrice": 0.50, "specialty": "High-Intent Wicketkeeper-Finisher"},
    {"id": "p-75", "name": "Krunal Pandya", "country": "India", "overseas": False, "role": "All-Rounder", "matches": 127, "runs": 1647, "strikeRate": 132.8, "wickets": 76, "economy": 7.37, "rating": 85, "isStar": False, "basePrice": 0.50, "specialty": "Street-Smart Left-Arm Spin & Finisher"},
    {"id": "p-76", "name": "Josh Hazlewood", "country": "Australia", "overseas": True, "role": "Bowler", "matches": 27, "runs": 19, "strikeRate": 82.6, "wickets": 35, "economy": 8.06, "rating": 91, "isStar": True, "basePrice": 0.50, "specialty": "Metronomic Hard-Length Pace Ace"},
    {"id": "p-77", "name": "Bhuvneshwar Kumar", "country": "India", "overseas": False, "role": "Bowler", "matches": 176, "runs": 306, "strikeRate": 94.4, "wickets": 181, "economy": 7.56, "rating": 86, "isStar": False, "basePrice": 0.50, "specialty": "Two-Time Purple Cap Swing Master"},
    {"id": "p-78", "name": "Venkatesh Iyer", "country": "India", "overseas": False, "role": "All-Rounder", "matches": 50, "runs": 1326, "strikeRate": 137.1, "wickets": 3, "economy": 10.6, "rating": 87, "isStar": False, "basePrice": 0.50, "specialty": "Big-Game Playoff Left-Hand Batter"},
    {"id": "p-79", "name": "Jacob Duffy", "country": "New Zealand", "overseas": True, "role": "Bowler", "matches": 118, "runs": 95, "strikeRate": 92.0, "wickets": 136, "economy": 8.18, "rating": 81, "isStar": False, "basePrice": 0.50, "specialty": "Tall New-Ball & Hard-Length Seamer"},
    {"id": "p-80", "name": "Yash Dayal", "country": "India", "overseas": False, "role": "Bowler", "matches": 28, "runs": 0, "strikeRate": 0.0, "wickets": 28, "economy": 9.35, "rating": 84, "isStar": False, "basePrice": 0.50, "specialty": "Left-Arm Swing & Death-Overs Control"},
    {"id": "p-81", "name": "Jacob Bethell", "country": "England", "overseas": True, "role": "All-Rounder", "matches": 58, "runs": 1140, "strikeRate": 141.5, "wickets": 16, "economy": 7.9, "rating": 83, "isStar": False, "basePrice": 0.50, "specialty": "Dynamic Young Left-Hand Batter & Spin"},
    {"id": "p-82", "name": "Ramandeep Singh", "country": "India", "overseas": False, "role": "All-Rounder", "matches": 20, "runs": 170, "strikeRate": 170.0, "wickets": 6, "economy": 9.0, "rating": 83, "isStar": False, "basePrice": 0.50, "specialty": "Power Finisher & Electric Fielder"},
    {"id": "p-83", "name": "Matheesha Pathirana", "country": "Sri Lanka", "overseas": True, "role": "Bowler", "matches": 20, "runs": 0, "strikeRate": 0.0, "wickets": 34, "economy": 7.88, "rating": 90, "isStar": True, "basePrice": 0.50, "specialty": "Slingy 150kph Death-Overs Specialist"},
    {"id": "p-84", "name": "Rachin Ravindra", "country": "New Zealand", "overseas": True, "role": "All-Rounder", "matches": 10, "runs": 222, "strikeRate": 160.9, "wickets": 0, "economy": 0.0, "rating": 86, "isStar": False, "basePrice": 0.50, "specialty": "Dynamic Left-Hand Opener & Spin"},
    {"id": "p-85", "name": "Nicholas Pooran", "country": "West Indies", "overseas": True, "role": "Batsman", "matches": 76, "runs": 1769, "strikeRate": 162.3, "wickets": 0, "economy": 0.0, "rating": 93, "isStar": True, "basePrice": 0.50, "specialty": "Left-Hand Death-Overs Six Hitter"},
    {"id": "p-86", "name": "Josh Inglis", "country": "Australia", "overseas": True, "role": "Batsman", "matches": 128, "runs": 3120, "strikeRate": 149.4, "wickets": 0, "economy": 0.0, "rating": 86, "isStar": False, "basePrice": 0.50, "specialty": "360-Degree Australian Wicketkeeper-Batter"},
    {"id": "p-87", "name": "Avesh Khan", "country": "India", "overseas": False, "role": "Bowler", "matches": 63, "runs": 41, "strikeRate": 128.1, "wickets": 74, "economy": 8.91, "rating": 85, "isStar": False, "basePrice": 0.50, "specialty": "Hard-Length Pace & Death Yorker Bowler"},
    {"id": "p-88", "name": "Yuzvendra Chahal", "country": "India", "overseas": False, "role": "Bowler", "matches": 160, "runs": 37, "strikeRate": 44.0, "wickets": 205, "economy": 7.84, "rating": 92, "isStar": True, "basePrice": 0.50, "specialty": "All-Time Leading IPL Wicket-Taker"},
    {"id": "p-89", "name": "Harpreet Brar", "country": "India", "overseas": False, "role": "Bowler", "matches": 41, "runs": 215, "strikeRate": 124.3, "wickets": 25, "economy": 7.91, "rating": 82, "isStar": False, "basePrice": 0.50, "specialty": "Economical Left-Arm Finger Spinner"},
    {"id": "p-90", "name": "Glenn Phillips", "country": "New Zealand", "overseas": True, "role": "All-Rounder", "matches": 8, "runs": 65, "strikeRate": 118.2, "wickets": 2, "economy": 7.45, "rating": 88, "isStar": True, "basePrice": 0.50, "specialty": "Explosive Finisher, Off-Spin & Gun Fielder"},
    {"id": "p-91", "name": "Washington Sundar", "country": "India", "overseas": False, "role": "All-Rounder", "matches": 60, "runs": 378, "strikeRate": 116.3, "wickets": 37, "economy": 7.54, "rating": 85, "isStar": False, "basePrice": 0.50, "specialty": "Powerplay Off-Spin Control & Technical LHB"},
    {"id": "p-92", "name": "Rashid Khan", "country": "Afghanistan", "overseas": True, "role": "Bowler", "matches": 121, "runs": 545, "strikeRate": 161.7, "wickets": 149, "economy": 6.82, "rating": 95, "isStar": True, "basePrice": 0.50, "specialty": "World #1 T20 Leg-Spinner & Lower-Order Hitter"},
    {"id": "p-93", "name": "Kagiso Rabada", "country": "South Africa", "overseas": True, "role": "Bowler", "matches": 80, "runs": 206, "strikeRate": 103.5, "wickets": 117, "economy": 8.48, "rating": 90, "isStar": True, "basePrice": 0.50, "specialty": "Express Pace & Rapid Strike Rate"},
    {"id": "p-94", "name": "Mohammed Siraj", "country": "India", "overseas": False, "role": "Bowler", "matches": 93, "runs": 109, "strikeRate": 89.3, "wickets": 93, "economy": 8.65, "rating": 89, "isStar": True, "basePrice": 0.50, "specialty": "Aggressive New-Ball Seam Attack"},
    {"id": "p-95", "name": "Rahul Tewatia", "country": "India", "overseas": False, "role": "All-Rounder", "matches": 93, "runs": 1013, "strikeRate": 134.2, "wickets": 32, "economy": 7.92, "rating": 84, "isStar": False, "basePrice": 0.50, "specialty": "Ice-Cold Last-Over Chase Specialist"},
    {"id": "p-96", "name": "Arjun Tendulkar", "country": "India", "overseas": False, "role": "Bowler", "matches": 5, "runs": 13, "strikeRate": 144.4, "wickets": 3, "economy": 9.36, "rating": 76, "isStar": False, "basePrice": 0.50, "specialty": "Left-Arm New-Ball Swing Seamer"},
    {"id": "p-97", "name": "Ashwani Kumar", "country": "India", "overseas": False, "role": "Bowler", "matches": 8, "runs": 12, "strikeRate": 92.3, "wickets": 11, "economy": 8.65, "rating": 77, "isStar": False, "basePrice": 0.50, "specialty": "Uncapped Left-Arm Pace & Wide-Yorker Prospect"},
]

PLAYER_DATABASE = DEFAULT_PLAYERS


def get_lan_ip():
    """Detect local Wi-Fi/hotspot IP quickly without ever blocking offline iPads."""
    for target in (("10.255.255.255", 1), ("8.8.8.8", 80)):
        s = None
        try:
            s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
            s.settimeout(0.4)
            s.connect(target)
            ip = s.getsockname()[0]
            if ip and not ip.startswith("127."):
                return ip
        except Exception:
            pass
        finally:
            if s:
                try:
                    s.close()
                except Exception:
                    pass
    try:
        ip = socket.gethostbyname(socket.gethostname())
        if ip and not ip.startswith("127."):
            return ip
    except Exception:
        pass
    return "127.0.0.1"


ACTIVE_PORT = DEFAULT_PORT
LAN_URL = f"http://{get_lan_ip()}:{ACTIVE_PORT}"


def round_cr(val):
    return round(float(val) * 100) / 100.0


def is_player_star(player):
    return bool(player.get("isStar", False)) or int(player.get("rating", 0)) >= 88


def normalize_role(raw):
    s = str(raw or "").strip().lower()
    if "bowl" in s:
        return "Bowler"
    if "all" in s or s == "ar":
        return "All-Rounder"
    return "Batsman"


def build_weighted_queue(players):
    """Weighted randomizer: standard/uncapped early, Star/Marquee players held back for later rounds."""
    remaining = list(players)
    ordered = []
    total = len(remaining)
    for step in range(total):
        progress = step / (total - 1) if total > 1 else 1.0
        weights = []
        for p in remaining:
            if is_player_star(p):
                weights.append(0.06 + (progress ** 2.8) * 14.0)
            else:
                weights.append(max(0.2, 6.0 * (1.0 - progress * 0.78)))
        total_w = sum(weights)
        r = random.random() * total_w
        picked = 0
        for idx, w in enumerate(weights):
            r -= w
            if r <= 0:
                picked = idx
                break
        ordered.append(remaining.pop(picked)["id"])
    return ordered


def parse_custom_pool(raw_text, fmt):
    text = (raw_text or "").strip()
    if not text:
        return False, None, "Upload or paste a non-empty JSON or CSV player list."
    rows = []
    try:
        if fmt == "json":
            data = json.loads(text)
            if not isinstance(data, list):
                return False, None, "JSON must be an array of player objects."
            rows = [r for r in data if isinstance(r, dict)]
        else:
            reader = csv.DictReader(io.StringIO(text))
            for r in reader:
                rows.append({(k or "").strip().lower(): (v or "").strip() for k, v in r.items()})
    except Exception as exc:
        return False, None, f"Failed to parse {fmt.upper()}: {exc}"

    players = []
    stamp = hex(int(time.time()))[-4:]
    for idx, row in enumerate(rows):
        lower_row = {str(k).strip().lower(): v for k, v in row.items()}
        name = str(lower_row.get("name") or lower_row.get("player") or lower_row.get("player_name") or "").strip()
        if not name:
            continue
        country = str(lower_row.get("country") or lower_row.get("nationality") or "India").strip() or "India"
        role = normalize_role(lower_row.get("role") or lower_row.get("category") or "Batsman")
        try:
            rating = max(60, min(99, int(round(float(lower_row.get("rating") or lower_row.get("overall") or 84)))))
        except Exception:
            rating = 84

        def _int(key, default):
            try:
                return max(0, int(round(float(lower_row.get(key) or default))))
            except Exception:
                return default

        def _float(key, default):
            try:
                return round(float(lower_row.get(key) or default), 2)
            except Exception:
                return default

        star_raw = lower_row.get("is_star", lower_row.get("isstar", lower_row.get("marquee", "")))
        if str(star_raw).strip() != "":
            is_star = str(star_raw).strip().lower() in ("true", "1", "yes", "star")
        else:
            is_star = rating >= 88
        specialty = str(lower_row.get("specialty") or lower_row.get("notes") or "").strip() or (
            f"{'Marquee ' if is_star else ''}{role} - {country}"
        )
        players.append({
            "id": f"custom-{idx + 1}-{stamp}",
            "name": name,
            "country": country,
            "overseas": country.lower() != "india",
            "role": role,
            "matches": _int("matches", 25),
            "runs": _int("runs", 350),
            "strikeRate": _float("strike_rate", _float("strikerate", _float("sr", 132.5))),
            "wickets": _int("wickets", 0),
            "economy": _float("economy", _float("econ", 0.0)),
            "rating": rating,
            "isStar": is_star,
            "basePrice": BASE_PRICE,
            "specialty": specialty,
        })

    if len(players) < 2:
        return False, None, "Need at least 2 valid players (columns: name, role, rating)."
    return True, players, None


class MultiRoomManager:
    def __init__(self):
        self.lock = threading.Lock()
        self.rooms = {}
        self.load_all_from_disk()

    def generate_room_code(self):
        for _ in range(100):
            code = "".join(random.choice(ROOM_ALPHABET) for _ in range(4))
            if code not in self.rooms:
                return code
        return f"IP{random.randint(10, 99)}"

    def save_all_to_disk(self):
        try:
            tmp_file = SAVE_FILE + ".tmp"
            with open(tmp_file, "w", encoding="utf-8") as f:
                json.dump({"version": 3, "savedAt": time.time(), "rooms": self.rooms}, f, indent=2)
            os.replace(tmp_file, SAVE_FILE)
        except Exception as exc:
            print(f"[Auto-Save Warning] {exc}")

    def load_all_from_disk(self):
        if not os.path.exists(SAVE_FILE):
            return
        try:
            with open(SAVE_FILE, "r", encoding="utf-8") as f:
                data = json.load(f)
            if isinstance(data, dict) and data.get("version") == 3 and isinstance(data.get("rooms"), dict):
                for code, room in data["rooms"].items():
                    if not isinstance(room, dict) or not room.get("roomCode"):
                        continue
                    if not room.get("allPlayers"):
                        room["allPlayers"] = list(DEFAULT_PLAYERS)
                    room.setdefault("tradeOffers", [])
                    room.setdefault("tradeHistory", [])
                    room["hostPresent"] = False
                    room["hostLastSeen"] = 0.0
                    if room.get("phase") in ("LIVE_AUCTION", "SOLD_SHOWCASE", "UNSOLD_SHOWCASE"):
                        room["hostDisconnectLock"] = True
                    else:
                        room["hostDisconnectLock"] = False
                    self.rooms[code.upper()] = room
                print(f"[Auto-Save] Restored {len(self.rooms)} room(s) from auction_save.json")
        except Exception as exc:
            print(f"[Load Warning] {exc}")

    def record_host_heartbeat_unlocked(self, room, now=None):
        ts = now if now is not None else time.time()
        room["hostLastSeen"] = ts
        if not room.get("hostPresent", False):
            room["hostPresent"] = True
            if room.get("phase") in ("LOBBY", "TRADING", "SUMMARY"):
                room["hostDisconnectLock"] = False

    def lock_for_host_disconnect_unlocked(self, room, now=None):
        ts = now if now is not None else time.time()
        was_present = room.get("hostPresent", True)
        room["hostPresent"] = False
        if room.get("phase") in ("LIVE_AUCTION", "SOLD_SHOWCASE", "UNSOLD_SHOWCASE"):
            already_locked = room.get("hostDisconnectLock", False)
            room["hostDisconnectLock"] = True
            if was_present or not already_locked:
                room["lastEventId"] = room.get("lastEventId", 1) + 1
                room["lastEventType"] = "HOST_LEFT"
                room["updatedAt"] = int(ts * 1000)
                self.save_all_to_disk()
        else:
            room["hostDisconnectLock"] = False

    def resume_from_host_unlocked(self, room):
        now = time.time()
        room["hostPresent"] = True
        room["hostLastSeen"] = now
        room["hostDisconnectLock"] = False
        room["lastEventId"] = room.get("lastEventId", 1) + 1
        room["lastEventType"] = "RESUME"
        room["updatedAt"] = int(now * 1000)
        self.save_all_to_disk()

    def _active_player(self, room):
        if not room["queueIds"]:
            return None
        pid = room["queueIds"][0]
        return next((p for p in room["allPlayers"] if p["id"] == pid), None)

    def _room_base_price(self, room):
        try:
            val = round_cr(float(room.get("basePrice", BASE_PRICE)))
            return val if val >= 0.25 else BASE_PRICE
        except Exception:
            return BASE_PRICE

    def _active_base_price(self, room, player=None):
        p = player if player is not None else self._active_player(room)
        if p is not None and p.get("customBasePrice") is not None:
            try:
                val = round_cr(float(p["customBasePrice"]))
                if val >= 0.25:
                    return val
            except Exception:
                pass
        return self._room_base_price(room)

    def _next_min_bid(self, room):
        if not room["highestBidderId"]:
            return self._active_base_price(room)
        return round_cr(room["currentBid"] + BID_INCREMENT)

    def _draw_next_weighted_index(self, room):
        if len(room["queueIds"]) <= 1:
            return 0
        override_id = room.get("manualOverrideNextId")
        if override_id:
            room["manualOverrideNextId"] = None
            if override_id in room["queueIds"]:
                return room["queueIds"].index(override_id)
        if not room.get("weightedRandomEnabled", True):
            return 0

        pmap = {p["id"]: p for p in room["allPlayers"]}
        total = max(1, room.get("totalPoolCount", len(room["allPlayers"])) - 1)
        progress = min(1.0, room.get("drawnCount", 0) / float(total))
        weights = []
        for pid in room["queueIds"]:
            p = pmap.get(pid)
            if not p:
                weights.append(1.0)
            elif is_player_star(p):
                weights.append(0.05 + (progress ** 2.7) * 14.0)
            else:
                weights.append(max(0.25, 6.2 * (1.0 - progress * 0.76)))
        total_w = sum(weights)
        r = random.random() * total_w
        for idx, w in enumerate(weights):
            r -= w
            if r <= 0:
                return idx
        return 0

    def create_room_unlocked(self, host_bidder_name=""):
        code = self.generate_room_code()
        host_token = f"host_{int(time.time())}_{random.randint(1000, 9999)}"
        pool = list(DEFAULT_PLAYERS)
        bidders = []
        clean_name = str(host_bidder_name or "").strip()
        if clean_name:
            bidders.append({
                "id": "b-1",
                "name": clean_name,
                "color": BIDDER_COLORS[0],
                "purse": STARTING_PURSE,
                "players": [],
            })

        room = {
            "roomCode": code,
            "hostToken": host_token,
            "phase": "LOBBY",
            "weightedRandomEnabled": True,
            "manualOverrideNextId": None,
            "customPoolLabel": f"97-Player IPL Pool ({len(pool)} Players)",
            "allPlayers": pool,
            "totalPoolCount": len(pool),
            "drawnCount": 0,
            "bidders": bidders,
            "queueIds": build_weighted_queue(pool),
            "basePrice": BASE_PRICE,
            "currentBid": BASE_PRICE,
            "highestBidderId": None,
            "gavelStage": 0,
            "hostPresent": True,
            "hostLastSeen": time.time(),
            "hostDisconnectLock": False,
            "bidHistory": [],
            "soldHistory": [],
            "unsoldIds": [],
            "showcase": None,
            "tradeOffers": [],
            "tradeHistory": [],
            "lastEventId": 1,
            "lastEventType": "NONE",
            "updatedAt": int(time.time() * 1000),
        }
        self.rooms[code] = room
        self.save_all_to_disk()
        return room, host_token

    def add_or_join_bidder_unlocked(self, room, raw_name):
        name = str(raw_name or "").strip()
        if not name:
            return False, None, "Please enter your name."
        if len(name) > 32:
            name = name[:32].strip()

        existing = next((b for b in room["bidders"] if b["name"].lower() == name.lower()), None)
        if existing:
            return True, existing, None

        next_num = len(room["bidders"]) + 1
        existing_ids = {b["id"] for b in room["bidders"]}
        while f"b-{next_num}" in existing_ids:
            next_num += 1

        bidder = {
            "id": f"b-{next_num}",
            "name": name,
            "color": BIDDER_COLORS[(next_num - 1) % len(BIDDER_COLORS)],
            "purse": STARTING_PURSE,
            "players": [],
        }
        room["bidders"].append(bidder)
        room["updatedAt"] = int(time.time() * 1000)
        self.save_all_to_disk()
        return True, bidder, None

    def remove_bidder_unlocked(self, room, bidder_id):
        if room["phase"] != "LOBBY":
            return False, "Bidders can only be removed before the auction starts."
        before = len(room["bidders"])
        room["bidders"] = [b for b in room["bidders"] if b["id"] != bidder_id]
        if len(room["bidders"]) == before:
            return False, "Bidder not found."
        room["updatedAt"] = int(time.time() * 1000)
        self.save_all_to_disk()
        return True, None

    def start_auction_unlocked(self, room):
        if len(room["bidders"]) < 1:
            return False, "Add or let at least 1 bidder join before starting."
        # NEVER add AI bots — only real human bidders participate
        for b in room["bidders"]:
            b["purse"] = STARTING_PURSE
            b["players"] = []

        room["queueIds"] = (
            build_weighted_queue(room["allPlayers"])
            if room.get("weightedRandomEnabled", True)
            else [p["id"] for p in room["allPlayers"]]
        )
        room["totalPoolCount"] = len(room["queueIds"])
        room["drawnCount"] = 0
        room["currentBid"] = self._active_base_price(room)
        room["highestBidderId"] = None
        room["gavelStage"] = 0
        room["hostPresent"] = True
        room["hostLastSeen"] = time.time()
        room["hostDisconnectLock"] = False
        room["bidHistory"] = []
        room["soldHistory"] = []
        room["unsoldIds"] = []
        room["showcase"] = None
        room["tradeOffers"] = []
        room["tradeHistory"] = []
        room["phase"] = "LIVE_AUCTION"
        room["lastEventId"] += 1
        room["lastEventType"] = "NEXT"
        room["updatedAt"] = int(time.time() * 1000)
        self.save_all_to_disk()
        return True, None

    def place_bid_unlocked(self, room, bidder_id, custom_amount=None):
        if room["phase"] != "LIVE_AUCTION":
            return False, "Auction is not live right now."
        if not room.get("hostPresent", True) or room.get("hostDisconnectLock", False):
            return False, "Auction Paused — Waiting for Auctioneer to Return."
        if not self._active_player(room):
            return False, "No active player on the block."
        bidder = next((b for b in room["bidders"] if b["id"] == bidder_id), None)
        if not bidder:
            return False, "Bidder not found in this room."
        if room["highestBidderId"] == bidder["id"]:
            return False, f"{bidder['name']} already has the highest bid."

        min_next = self._next_min_bid(room)
        target = min_next
        is_jump = False

        if custom_amount is not None and custom_amount != "":
            try:
                rounded = round_cr(float(custom_amount))
            except Exception:
                return False, "Enter a valid bid number."
            lakhs_int = int(round(rounded * 100))
            if lakhs_int % 25 != 0:
                return False, "Bid must be in exact Rs. 25 Lakhs (0.25 Cr) steps."
            if room["highestBidderId"]:
                if rounded <= room["currentBid"]:
                    return False, f"Bid must be higher than Rs. {room['currentBid']:.2f} Cr."
            else:
                active_bp = self._active_base_price(room)
                if rounded < active_bp:
                    return False, f"Opening bid must be at least Rs. {active_bp:.2f} Cr."
            is_jump = rounded > min_next
            target = rounded

        if target > bidder["purse"]:
            return False, f"{bidder['name']} only has Rs. {bidder['purse']:.2f} Cr left."

        room["currentBid"] = target
        room["highestBidderId"] = bidder["id"]
        room["gavelStage"] = 0
        room["lastEventId"] += 1
        room["lastEventType"] = "BID"
        room["updatedAt"] = int(time.time() * 1000)
        room["bidHistory"].insert(0, {
            "id": f"{int(time.time() * 1000)}-{room['lastEventId']}",
            "bidderId": bidder["id"],
            "bidderName": bidder["name"],
            "bidderColor": bidder["color"],
            "amount": target,
            "isCustomJump": is_jump,
            "timestamp": int(time.time() * 1000),
        })
        room["bidHistory"] = room["bidHistory"][:50]
        self.save_all_to_disk()
        return True, None

    def set_base_price_unlocked(self, room, raw_amount):
        try:
            val = round_cr(float(raw_amount))
        except Exception:
            return False, "Enter a valid starting bid amount."
        lakhs_int = int(round(val * 100))
        if val < 0.25 or val > 50.0:
            return False, "Starting bid must be between Rs. 25 L (0.25 Cr) and Rs. 50 Cr."
        if lakhs_int % 25 != 0:
            return False, "Starting bid must be in Rs. 25 Lakhs (0.25 Cr) increments."
        room["basePrice"] = val
        # If live on block with no bids yet, immediately update the current player's starting bid!
        if room["phase"] == "LIVE_AUCTION" and not room.get("highestBidderId"):
            active = self._active_player(room)
            if active is not None:
                active.pop("customBasePrice", None)
            room["currentBid"] = val
        room["updatedAt"] = int(time.time() * 1000)
        self.save_all_to_disk()
        return True, None

    def call_gavel_warning_unlocked(self, room, raw_stage):
        if room["phase"] != "LIVE_AUCTION":
            return False, "Gavel calls are only available during a live player auction."
        if not room.get("highestBidderId"):
            return False, "Wait for an opening bid before calling Going Once or Going Twice."
        try:
            stage = int(raw_stage)
        except Exception:
            stage = 1
        if stage not in (0, 1, 2):
            stage = 1
        room["gavelStage"] = stage
        room["lastEventId"] += 1
        room["lastEventType"] = "GAVEL_ONCE" if stage == 1 else ("GAVEL_TWICE" if stage == 2 else "GAVEL_RESET")
        room["updatedAt"] = int(time.time() * 1000)
        self.save_all_to_disk()
        return True, None

    def finalize_player_unlocked(self, room, force_unsold=False):
        """ONLY triggered explicitly by the Auctioneer clicking Sell Player or Mark Unsold."""
        player = self._active_player(room)
        if not player:
            return False, "No active player on the block."

        winner = None
        if not force_unsold:
            if not room["highestBidderId"]:
                return False, "No bid placed yet. Wait for a bid or click Mark Unsold."
            winner = next((b for b in room["bidders"] if b["id"] == room["highestBidderId"]), None)
            if not winner:
                return False, "Highest bidder not found."

        room["queueIds"].pop(0)
        room["drawnCount"] = room.get("drawnCount", 0) + 1
        now = time.time()

        if winner:
            winner["purse"] = round_cr(winner["purse"] - room["currentBid"])
            winner["players"].append({"player": player, "price": room["currentBid"]})
            room["soldHistory"].insert(0, {
                "player": player,
                "bidderId": winner["id"],
                "bidderName": winner["name"],
                "bidderColor": winner["color"],
                "price": room["currentBid"],
                "timestamp": int(now * 1000),
            })
            room["phase"] = "SOLD_SHOWCASE"
            room["showcase"] = {
                "type": "SOLD",
                "player": player,
                "bidderId": winner["id"],
                "bidderName": winner["name"],
                "bidderColor": winner["color"],
                "remainingPurse": winner["purse"],
                "price": room["currentBid"],
            }
            room["lastEventType"] = "SOLD"
        else:
            room["unsoldIds"].append(player["id"])
            room["phase"] = "UNSOLD_SHOWCASE"
            room["showcase"] = {
                "type": "UNSOLD",
                "player": player,
                "bidderId": None,
                "bidderName": None,
                "bidderColor": None,
                "remainingPurse": None,
                "price": self._active_base_price(room, player),
            }
            room["lastEventType"] = "UNSOLD"

        room["gavelStage"] = 0
        room["lastEventId"] += 1
        room["updatedAt"] = int(now * 1000)
        self.save_all_to_disk()
        return True, None

    def advance_next_unlocked(self, room, chosen_player_id=None, custom_base_price=None):
        """Called ONLY when the Auctioneer clicks Next Player (optionally specifying exact next player)."""
        room["showcase"] = None
        room["highestBidderId"] = None
        room["gavelStage"] = 0
        room["hostDisconnectLock"] = False
        room["bidHistory"] = []

        if chosen_player_id:
            if chosen_player_id in room["unsoldIds"]:
                room["unsoldIds"].remove(chosen_player_id)
            if chosen_player_id in room["queueIds"]:
                room["queueIds"].remove(chosen_player_id)
            if any(p["id"] == chosen_player_id for p in room["allPlayers"]) and not any(
                s["player"]["id"] == chosen_player_id for s in room["soldHistory"]
            ):
                room["queueIds"].insert(0, chosen_player_id)
                room["manualOverrideNextId"] = None

        if not room["queueIds"]:
            room["currentBid"] = self._room_base_price(room)
            room["phase"] = "TRADING" if len(room["bidders"]) >= 2 else "SUMMARY"
        else:
            if not chosen_player_id:
                idx = self._draw_next_weighted_index(room)
                if idx > 0:
                    pid = room["queueIds"].pop(idx)
                    room["queueIds"].insert(0, pid)
            active = self._active_player(room)
            if active is not None and custom_base_price is not None and custom_base_price != "":
                try:
                    cbp = round_cr(float(custom_base_price))
                    if cbp >= 0.25 and int(round(cbp * 100)) % 25 == 0:
                        active["customBasePrice"] = cbp
                except Exception:
                    pass
            room["currentBid"] = self._active_base_price(room, active)
            room["phase"] = "LIVE_AUCTION"

        room["lastEventId"] += 1
        room["lastEventType"] = "NEXT"
        room["updatedAt"] = int(time.time() * 1000)
        self.save_all_to_disk()

    def stop_auction_for_trading_unlocked(self, room):
        """Auctioneer stops the live auction and opens the Trading Phase."""
        if room["phase"] == "LOBBY":
            return False, "Start the auction first before stopping for trading."
        room["showcase"] = None
        room["currentBid"] = self._room_base_price(room)
        room["highestBidderId"] = None
        room["gavelStage"] = 0
        room["bidHistory"] = []
        room["hostDisconnectLock"] = False
        room["phase"] = "TRADING"
        room.setdefault("tradeOffers", [])
        room.setdefault("tradeHistory", [])
        room["lastEventId"] += 1
        room["lastEventType"] = "TRADING_OPEN"
        room["updatedAt"] = int(time.time() * 1000)
        self.save_all_to_disk()
        return True, None

    def resume_auction_from_trading_unlocked(self, room):
        """Auctioneer resumes live auction from Trading/Summary if players remain."""
        if not room["queueIds"]:
            return False, "No remaining players in queue. Add a custom player or re-add unsold players first."
        room["showcase"] = None
        room["currentBid"] = self._active_base_price(room)
        room["highestBidderId"] = None
        room["gavelStage"] = 0
        room["bidHistory"] = []
        room["hostPresent"] = True
        room["hostLastSeen"] = time.time()
        room["hostDisconnectLock"] = False
        room["phase"] = "LIVE_AUCTION"
        room["lastEventId"] += 1
        room["lastEventType"] = "NEXT"
        room["updatedAt"] = int(time.time() * 1000)
        self.save_all_to_disk()
        return True, None

    def finish_auction_unlocked(self, room):
        """Auctioneer closes trading and locks final rosters."""
        room["showcase"] = None
        room["tradeOffers"] = []
        room["hostDisconnectLock"] = False
        room["phase"] = "SUMMARY"
        room["lastEventId"] += 1
        room["lastEventType"] = "FINISHED"
        room["updatedAt"] = int(time.time() * 1000)
        self.save_all_to_disk()
        return True, None

    def _validate_trade_terms_unlocked(self, room, from_id, to_id, give_ids, want_ids, cash_delta_raw):
        if room["phase"] != "TRADING":
            return False, None, "Trading is only open after the Auctioneer stops the auction."
        if not from_id or not to_id or from_id == to_id:
            return False, None, "Pick two different bidders to trade."

        from_b = next((b for b in room["bidders"] if b["id"] == from_id), None)
        to_b = next((b for b in room["bidders"] if b["id"] == to_id), None)
        if not from_b or not to_b:
            return False, None, "Selected bidder not found."

        give_unique = []
        for pid in (give_ids or []):
            spid = str(pid)
            if spid and spid not in give_unique:
                give_unique.append(spid)

        want_unique = []
        for pid in (want_ids or []):
            spid = str(pid)
            if spid and spid not in want_unique:
                want_unique.append(spid)

        try:
            cash_delta = round_cr(float(cash_delta_raw or 0.0))
        except Exception:
            return False, None, "Enter a valid cash amount."

        lakhs_int = int(round(abs(cash_delta) * 100))
        if lakhs_int % 25 != 0:
            return False, None, "Cash amount must be in Rs. 25 Lakhs (0.25 Cr) increments."

        if not give_unique and not want_unique and cash_delta == 0:
            return False, None, "Select at least one player or a cash amount to trade."

        from_owned = {item["player"]["id"]: item for item in from_b["players"]}
        to_owned = {item["player"]["id"]: item for item in to_b["players"]}

        give_items = []
        for pid in give_unique:
            if pid not in from_owned:
                return False, None, f"{from_b['name']} no longer owns one of the selected players."
            give_items.append(from_owned[pid])

        want_items = []
        for pid in want_unique:
            if pid not in to_owned:
                return False, None, f"{to_b['name']} no longer owns one of the selected players."
            want_items.append(to_owned[pid])

        # cash_delta > 0: from_b pays to_b. cash_delta < 0: to_b pays from_b.
        if cash_delta > 0 and from_b["purse"] < cash_delta:
            return False, None, f"{from_b['name']} only has Rs. {from_b['purse']:.2f} Cr left."
        if cash_delta < 0 and to_b["purse"] < abs(cash_delta):
            return False, None, f"{to_b['name']} only has Rs. {to_b['purse']:.2f} Cr left."

        return True, {
            "fromBidder": from_b,
            "toBidder": to_b,
            "giveIds": give_unique,
            "wantIds": want_unique,
            "giveItems": give_items,
            "wantItems": want_items,
            "cashDelta": cash_delta,
        }, None

    def _apply_validated_trade_unlocked(self, room, parsed):
        from_b = parsed["fromBidder"]
        to_b = parsed["toBidder"]
        give_ids = set(parsed["giveIds"])
        want_ids = set(parsed["wantIds"])
        cash_delta = parsed["cashDelta"]

        moved_from = [item for item in from_b["players"] if item["player"]["id"] in give_ids]
        moved_to = [item for item in to_b["players"] if item["player"]["id"] in want_ids]

        from_b["players"] = [item for item in from_b["players"] if item["player"]["id"] not in give_ids]
        to_b["players"] = [item for item in to_b["players"] if item["player"]["id"] not in want_ids]

        from_b["players"].extend(moved_to)
        to_b["players"].extend(moved_from)

        from_b["purse"] = round_cr(from_b["purse"] - cash_delta)
        to_b["purse"] = round_cr(to_b["purse"] + cash_delta)

        record = {
            "id": f"tr-{int(time.time() * 1000)}-{random.randint(100, 999)}",
            "fromBidderId": from_b["id"],
            "fromBidderName": from_b["name"],
            "fromBidderColor": from_b["color"],
            "toBidderId": to_b["id"],
            "toBidderName": to_b["name"],
            "toBidderColor": to_b["color"],
            "givePlayers": [item["player"] for item in moved_from],
            "wantPlayers": [item["player"] for item in moved_to],
            "cashDelta": cash_delta,
            "timestamp": int(time.time() * 1000),
        }
        room.setdefault("tradeHistory", []).insert(0, record)

        # Clean out any pending offers that are now invalid (moved players or insufficient purse)
        moved_all = give_ids | want_ids
        cleaned_offers = []
        for offer in room.get("tradeOffers", []):
            offer_pids = set(offer.get("givePlayerIds", [])) | set(offer.get("wantPlayerIds", []))
            if offer_pids & moved_all:
                continue
            ok_still, _, _ = self._validate_trade_terms_unlocked(
                room,
                offer.get("fromBidderId"),
                offer.get("toBidderId"),
                offer.get("givePlayerIds", []),
                offer.get("wantPlayerIds", []),
                offer.get("cashDelta", 0.0),
            )
            if ok_still:
                cleaned_offers.append(offer)
        room["tradeOffers"] = cleaned_offers

        room["lastEventId"] += 1
        room["lastEventType"] = "TRADE_DONE"
        room["updatedAt"] = int(time.time() * 1000)
        self.save_all_to_disk()
        return record

    def propose_trade_unlocked(self, room, from_id, to_id, give_ids, want_ids, cash_delta_raw):
        ok, parsed, err = self._validate_trade_terms_unlocked(
            room, from_id, to_id, give_ids, want_ids, cash_delta_raw
        )
        if not ok:
            return False, None, err

        offer = {
            "id": f"offer-{int(time.time() * 1000)}-{random.randint(100, 999)}",
            "fromBidderId": parsed["fromBidder"]["id"],
            "fromBidderName": parsed["fromBidder"]["name"],
            "fromBidderColor": parsed["fromBidder"]["color"],
            "toBidderId": parsed["toBidder"]["id"],
            "toBidderName": parsed["toBidder"]["name"],
            "toBidderColor": parsed["toBidder"]["color"],
            "givePlayerIds": parsed["giveIds"],
            "wantPlayerIds": parsed["wantIds"],
            "givePlayers": [item["player"] for item in parsed["giveItems"]],
            "wantPlayers": [item["player"] for item in parsed["wantItems"]],
            "cashDelta": parsed["cashDelta"],
            "timestamp": int(time.time() * 1000),
        }
        room.setdefault("tradeOffers", []).insert(0, offer)
        room["lastEventId"] += 1
        room["lastEventType"] = "TRADE_OFFER"
        room["updatedAt"] = int(time.time() * 1000)
        self.save_all_to_disk()
        return True, offer, None

    def execute_direct_trade_unlocked(self, room, from_id, to_id, give_ids, want_ids, cash_delta_raw):
        ok, parsed, err = self._validate_trade_terms_unlocked(
            room, from_id, to_id, give_ids, want_ids, cash_delta_raw
        )
        if not ok:
            return False, None, err
        record = self._apply_validated_trade_unlocked(room, parsed)
        return True, record, None

    def accept_trade_unlocked(self, room, trade_id, actor_bidder_id="", is_host=False):
        offers = room.get("tradeOffers", [])
        offer = next((o for o in offers if o["id"] == trade_id), None)
        if not offer:
            return False, None, "Trade offer not found or already closed."
        if not is_host and actor_bidder_id != offer["toBidderId"]:
            return False, None, f"Only {offer['toBidderName']} (or the Auctioneer) can accept this offer."

        ok, parsed, err = self._validate_trade_terms_unlocked(
            room,
            offer["fromBidderId"],
            offer["toBidderId"],
            offer.get("givePlayerIds", []),
            offer.get("wantPlayerIds", []),
            offer.get("cashDelta", 0.0),
        )
        if not ok:
            room["tradeOffers"] = [o for o in offers if o["id"] != trade_id]
            room["updatedAt"] = int(time.time() * 1000)
            self.save_all_to_disk()
            return False, None, err

        room["tradeOffers"] = [o for o in offers if o["id"] != trade_id]
        record = self._apply_validated_trade_unlocked(room, parsed)
        return True, record, None

    def remove_trade_offer_unlocked(self, room, trade_id):
        offers = room.get("tradeOffers", [])
        before = len(offers)
        room["tradeOffers"] = [o for o in offers if o["id"] != trade_id]
        if len(room["tradeOffers"]) == before:
            return False, "Trade offer not found."
        room["lastEventId"] += 1
        room["lastEventType"] = "TRADE_CANCEL"
        room["updatedAt"] = int(time.time() * 1000)
        self.save_all_to_disk()
        return True, None

    def host_push_player_unlocked(self, room, player_id, mode="LIVE", custom_base_price=None):
        if room["phase"] == "LOBBY":
            return False, "Start the auction first.", False
        player = next((p for p in room["allPlayers"] if p["id"] == player_id), None)
        if not player:
            return False, "Selected player not found in pool.", False
        if any(s["player"]["id"] == player_id for s in room["soldHistory"]):
            return False, f"{player['name']} has already been sold.", False

        if custom_base_price is not None and custom_base_price != "":
            try:
                cbp = round_cr(float(custom_base_price))
                if cbp >= 0.25 and int(round(cbp * 100)) % 25 == 0:
                    player["customBasePrice"] = cbp
            except Exception:
                pass

        if player_id in room["unsoldIds"]:
            room["unsoldIds"].remove(player_id)

        is_already_active = room["phase"] == "LIVE_AUCTION" and room["queueIds"] and room["queueIds"][0] == player_id
        if is_already_active:
            if not room.get("highestBidderId"):
                room["currentBid"] = self._active_base_price(room, player)
                room["updatedAt"] = int(time.time() * 1000)
                self.save_all_to_disk()
            return True, f"{player['name']} is already on the block.", True

        has_active_bid = room["phase"] == "LIVE_AUCTION" and bool(room.get("highestBidderId"))
        can_push_live = (mode == "LIVE") and not has_active_bid

        if player_id in room["queueIds"]:
            room["queueIds"].remove(player_id)

        if can_push_live:
            room["queueIds"].insert(0, player_id)
            room["manualOverrideNextId"] = None
            room["showcase"] = None
            room["phase"] = "LIVE_AUCTION"
            room["currentBid"] = self._active_base_price(room, player)
            room["highestBidderId"] = None
            room["gavelStage"] = 0
            room["hostDisconnectLock"] = False
            room["bidHistory"] = []
            room["lastEventId"] += 1
            room["lastEventType"] = "NEXT"
            room["updatedAt"] = int(time.time() * 1000)
            self.save_all_to_disk()
            return True, f"{player['name']} is now LIVE on the block!", True

        insert_at = 1 if (room["phase"] == "LIVE_AUCTION" and room["queueIds"]) else 0
        room["queueIds"].insert(insert_at, player_id)
        room["manualOverrideNextId"] = player_id
        room["updatedAt"] = int(time.time() * 1000)
        self.save_all_to_disk()
        reason = (
            f"Bid in progress — {player['name']} will come up next!"
            if has_active_bid
            else f"{player['name']} is set as Next Up!"
        )
        return True, reason, False

    def host_add_custom_player_unlocked(self, room, name_raw, role_raw="Batsman", country_raw="India", rating_raw=85, mode="LIVE", custom_base_price=None):
        if room["phase"] == "LOBBY":
            return False, "Start the auction before sending custom players to the block.", False
        name = str(name_raw or "").strip()
        if not name:
            return False, "Enter a player name.", False
        role = normalize_role(role_raw)
        country = str(country_raw or "India").strip() or "India"
        try:
            rating = max(60, min(99, int(round(float(rating_raw)))))
        except Exception:
            rating = 85

        bp = self._room_base_price(room)
        cbp_val = None
        if custom_base_price is not None and custom_base_price != "":
            try:
                cand = round_cr(float(custom_base_price))
                if cand >= 0.25 and int(round(cand * 100)) % 25 == 0:
                    bp = cand
                    cbp_val = cand
            except Exception:
                pass

        custom_player = {
            "id": f"host-custom-{int(time.time() * 1000)}-{random.randint(100, 999)}",
            "name": name,
            "country": country,
            "overseas": country.lower() != "india",
            "role": role,
            "matches": 0,
            "runs": 0,
            "strikeRate": 0.0,
            "wickets": 0,
            "economy": 0.0,
            "rating": rating,
            "isStar": rating >= 88,
            "basePrice": bp,
            "specialty": f"Custom Entry - {role}",
        }
        if cbp_val is not None:
            custom_player["customBasePrice"] = cbp_val
        room["allPlayers"].append(custom_player)
        room["totalPoolCount"] = len(room["allPlayers"])
        return self.host_push_player_unlocked(room, custom_player["id"], mode=mode, custom_base_price=cbp_val)

    def check_host_presence_all(self):
        """Checks host heartbeat only during live auction — NO timer ticks, NO auto-sell, NO AI."""
        now = time.time()
        with self.lock:
            for room in self.rooms.values():
                if room["phase"] in ("LIVE_AUCTION", "SOLD_SHOWCASE", "UNSOLD_SHOWCASE"):
                    if room.get("hostPresent", True):
                        last_seen = float(room.get("hostLastSeen") or 0.0)
                        if last_seen > 0 and (now - last_seen) > HOST_TIMEOUT_SECONDS:
                            self.lock_for_host_disconnect_unlocked(room, now=now)

    def public_room_unlocked(self, room):
        active = self._active_player(room) if room["phase"] == "LIVE_AUCTION" else None
        highest = (
            next((b for b in room["bidders"] if b["id"] == room["highestBidderId"]), None)
            if room["highestBidderId"]
            else None
        )
        room_bp = self._room_base_price(room)
        return {
            "roomCode": room["roomCode"],
            "phase": room["phase"],
            "weightedRandomEnabled": room.get("weightedRandomEnabled", True),
            "manualOverrideNextId": room.get("manualOverrideNextId"),
            "customPoolLabel": room.get("customPoolLabel", "97-Player IPL Pool"),
            "totalPoolCount": room.get("totalPoolCount", len(room["allPlayers"])),
            "drawnCount": room.get("drawnCount", 0),
            "serverTime": int(time.time() * 1000),
            "lanUrl": LAN_URL,
            "rules": {
                "startingPurse": STARTING_PURSE,
                "basePrice": room_bp,
                "bidIncrement": BID_INCREMENT,
            },
            "activeBasePrice": self._active_base_price(room, active),
            "gavelStage": int(room.get("gavelStage", 0)),
            "bidders": room["bidders"],
            "queueIds": room["queueIds"],
            "activePlayer": active,
            "currentBid": room["currentBid"],
            "highestBidderId": room["highestBidderId"],
            "highestBidderName": highest["name"] if highest else None,
            "highestBidderColor": highest["color"] if highest else None,
            "hostPresent": bool(room.get("hostPresent", True)),
            "hostDisconnectLock": bool(room.get("hostDisconnectLock", False)),
            "hostLastSeen": int(float(room.get("hostLastSeen") or 0.0) * 1000),
            "hostTimeoutSeconds": HOST_TIMEOUT_SECONDS,
            "bidHistory": room["bidHistory"],
            "soldHistory": room["soldHistory"],
            "unsoldIds": room["unsoldIds"],
            "showcase": room["showcase"],
            "tradeOffers": room.get("tradeOffers", []),
            "tradeHistory": room.get("tradeHistory", []),
            "lastEventId": room["lastEventId"],
            "lastEventType": room["lastEventType"],
            "updatedAt": room.get("updatedAt", 0),
            "allPlayers": room["allPlayers"],
        }

    def overview_unlocked(self):
        ordered = sorted(self.rooms.values(), key=lambda r: r.get("updatedAt", 0), reverse=True)[:12]
        saved = []
        for r in ordered:
            saved.append({
                "roomCode": r["roomCode"],
                "phase": r["phase"],
                "bidderCount": len(r["bidders"]),
                "soldCount": len(r["soldHistory"]),
                "remainingCount": len(r["queueIds"]),
                "tradeCount": len(r.get("tradeHistory", [])),
                "hostPresent": bool(r.get("hostPresent", True)),
                "hostDisconnectLock": bool(r.get("hostDisconnectLock", False)),
                "updatedAt": r.get("updatedAt", 0),
            })
        return {
            "lanUrl": LAN_URL,
            "hasSavedRooms": len(saved) > 0,
            "savedRooms": saved,
            "rules": {
                "startingPurse": STARTING_PURSE,
                "basePrice": BASE_PRICE,
                "bidIncrement": BID_INCREMENT,
            },
        }


MANAGER = MultiRoomManager()


def host_watchdog_loop():
    while True:
        time.sleep(0.5)
        MANAGER.check_host_presence_all()


class ReusableThreadingHTTPServer(ThreadingHTTPServer):
    allow_reuse_address = True
    daemon_threads = True

    def server_bind(self):
        try:
            self.socket.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
        except Exception:
            pass
        super().server_bind()


class AuctionHTTPHandler(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def log_message(self, fmt, *args):
        return

    def _safe_write(self, data):
        try:
            self.wfile.write(data)
        except (BrokenPipeError, ConnectionResetError, OSError):
            pass

    def _send_json(self, status, payload):
        raw = json.dumps(payload).encode("utf-8")
        try:
            self.send_response(status)
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Cache-Control", "no-store, no-cache, must-revalidate")
            self.send_header("Access-Control-Allow-Origin", "*")
            self.send_header("Content-Length", str(len(raw)))
            self.end_headers()
            self._safe_write(raw)
        except (BrokenPipeError, ConnectionResetError, OSError):
            pass

    def _serve_file(self, filename, content_type):
        fpath = os.path.join(BASE_DIR, filename)
        if not os.path.isfile(fpath):
            try:
                self.send_error(404, f"{filename} not found in {BASE_DIR}")
            except OSError:
                pass
            return
        with open(fpath, "rb") as f:
            data = f.read()
        try:
            self.send_response(200)
            self.send_header("Content-Type", content_type)
            self.send_header("Cache-Control", "no-store, no-cache, must-revalidate")
            self.send_header("Content-Length", str(len(data)))
            self.end_headers()
            self._safe_write(data)
        except (BrokenPipeError, ConnectionResetError, OSError):
            pass

    def do_OPTIONS(self):
        try:
            self.send_response(204)
            self.send_header("Access-Control-Allow-Origin", "*")
            self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
            self.send_header("Access-Control-Allow-Headers", "Content-Type")
            self.send_header("Content-Length", "0")
            self.end_headers()
        except OSError:
            pass

    def do_GET(self):
        parsed = urlparse(self.path)
        path = parsed.path
        qs = parse_qs(parsed.query)

        if path == "/favicon.ico":
            try:
                self.send_response(204)
                self.send_header("Content-Length", "0")
                self.end_headers()
            except OSError:
                pass
            return

        if path == "/api/state":
            code = (qs.get("room") or [""])[0].strip().upper()
            role = (qs.get("role") or [""])[0].strip().lower()
            with MANAGER.lock:
                if not code:
                    self._send_json(200, {"ok": True, "overview": MANAGER.overview_unlocked()})
                    return
                room = MANAGER.rooms.get(code)
                if not room:
                    self._send_json(404, {"ok": False, "error": f"Room {code} not found.", "overview": MANAGER.overview_unlocked()})
                    return
                if role == "host":
                    MANAGER.record_host_heartbeat_unlocked(room)
                self._send_json(200, {
                    "ok": True,
                    "room": MANAGER.public_room_unlocked(room),
                    "overview": MANAGER.overview_unlocked(),
                })
        elif path == "/api/room_info":
            code = (qs.get("code") or [""])[0].strip().upper()
            with MANAGER.lock:
                room = MANAGER.rooms.get(code)
                if not room:
                    self._send_json(404, {"ok": False, "error": f'Room "{code}" does not exist.'})
                    return
                self._send_json(200, {
                    "ok": True,
                    "roomCode": room["roomCode"],
                    "phase": room["phase"],
                    "bidderCount": len(room["bidders"]),
                    "bidders": [{"id": b["id"], "name": b["name"]} for b in room["bidders"]],
                })
        elif path in ("/", "/index.html"):
            self._serve_file("index.html", "text/html; charset=utf-8")
        elif path == "/styles.css":
            self._serve_file("styles.css", "text/css; charset=utf-8")
        elif path == "/app.js":
            self._serve_file("app.js", "application/javascript; charset=utf-8")
        else:
            try:
                self.send_error(404, "Not Found")
            except OSError:
                pass

    def do_POST(self):
        parsed = urlparse(self.path)
        if parsed.path != "/api/action":
            try:
                self.send_error(404, "Not Found")
            except OSError:
                pass
            return

        try:
            length = int(self.headers.get("Content-Length") or "0")
        except ValueError:
            length = 0
        raw = self.rfile.read(length) if length > 0 else b"{}"
        try:
            body = json.loads(raw.decode("utf-8"))
        except Exception:
            self._send_json(400, {"ok": False, "error": "Invalid JSON request."})
            return

        action = body.get("type")
        payload = body.get("payload") or {}

        with MANAGER.lock:
            if action == "CREATE_ROOM":
                host_name = payload.get("hostBidderName") or ""
                room, token = MANAGER.create_room_unlocked(host_bidder_name=host_name)
                bidder_id = room["bidders"][0]["id"] if room["bidders"] else ""
                bidder_name = room["bidders"][0]["name"] if room["bidders"] else ""
                self._send_json(200, {
                    "ok": True,
                    "roomCode": room["roomCode"],
                    "hostToken": token,
                    "bidderId": bidder_id,
                    "bidderName": bidder_name,
                    "room": MANAGER.public_room_unlocked(room),
                    "overview": MANAGER.overview_unlocked(),
                })
                return

            code = str(body.get("roomCode") or payload.get("roomCode") or "").strip().upper()
            room = MANAGER.rooms.get(code)
            if not room:
                self._send_json(404, {"ok": False, "error": f'Room "{code}" not found.'})
                return

            if action == "HOST_LEAVE":
                MANAGER.lock_for_host_disconnect_unlocked(room)
                self._send_json(200, {
                    "ok": True,
                    "room": MANAGER.public_room_unlocked(room),
                    "overview": MANAGER.overview_unlocked(),
                })
                return

            if action == "HOST_REJOIN":
                MANAGER.record_host_heartbeat_unlocked(room)
                if payload.get("autoResume"):
                    MANAGER.resume_from_host_unlocked(room)
                self._send_json(200, {
                    "ok": True,
                    "room": MANAGER.public_room_unlocked(room),
                    "overview": MANAGER.overview_unlocked(),
                })
                return

            if action not in (
                "JOIN_ROOM",
                "PLACE_BID",
                "PROPOSE_TRADE",
                "ACCEPT_TRADE",
                "DECLINE_TRADE",
                "CANCEL_TRADE",
            ):
                MANAGER.record_host_heartbeat_unlocked(room)

            if action == "JOIN_ROOM":
                ok, bidder, err = MANAGER.add_or_join_bidder_unlocked(room, payload.get("name"))
                if not ok:
                    self._send_json(400, {"ok": False, "error": err})
                    return
                self._send_json(200, {
                    "ok": True,
                    "roomCode": room["roomCode"],
                    "bidderId": bidder["id"],
                    "bidderName": bidder["name"],
                    "room": MANAGER.public_room_unlocked(room),
                })
                return

            elif action == "ADD_BIDDER":
                ok, bidder, err = MANAGER.add_or_join_bidder_unlocked(room, payload.get("name"))
                if not ok:
                    self._send_json(400, {"ok": False, "error": err})
                    return

            elif action == "REMOVE_BIDDER":
                ok, err = MANAGER.remove_bidder_unlocked(room, str(payload.get("bidderId") or ""))
                if not ok:
                    self._send_json(400, {"ok": False, "error": err})
                    return

            elif action == "SET_WEIGHTED_RANDOM":
                room["weightedRandomEnabled"] = bool(payload.get("enabled", True))
                if room["phase"] == "LOBBY":
                    room["queueIds"] = (
                        build_weighted_queue(room["allPlayers"])
                        if room["weightedRandomEnabled"]
                        else [p["id"] for p in room["allPlayers"]]
                    )
                room["updatedAt"] = int(time.time() * 1000)
                MANAGER.save_all_to_disk()

            elif action == "UPLOAD_PLAYER_POOL":
                if room["phase"] != "LOBBY":
                    self._send_json(400, {"ok": False, "error": "Upload custom player lists in the Room Lobby."})
                    return
                fmt = "csv" if payload.get("format") == "csv" else "json"
                ok, parsed_players, err = parse_custom_pool(payload.get("content", ""), fmt)
                if not ok:
                    self._send_json(400, {"ok": False, "error": err})
                    return
                room["allPlayers"] = parsed_players
                room["totalPoolCount"] = len(parsed_players)
                room["drawnCount"] = 0
                room["queueIds"] = (
                    build_weighted_queue(parsed_players)
                    if room.get("weightedRandomEnabled", True)
                    else [p["id"] for p in parsed_players]
                )
                fname = str(payload.get("filename") or f"Custom {fmt.upper()} Pool").strip()
                room["customPoolLabel"] = f"{fname} ({len(parsed_players)} Players)"
                room["updatedAt"] = int(time.time() * 1000)
                MANAGER.save_all_to_disk()

            elif action == "RESET_DEFAULT_POOL":
                if room["phase"] == "LOBBY":
                    pool = list(DEFAULT_PLAYERS)
                    room["allPlayers"] = pool
                    room["totalPoolCount"] = len(pool)
                    room["drawnCount"] = 0
                    room["queueIds"] = (
                        build_weighted_queue(pool)
                        if room.get("weightedRandomEnabled", True)
                        else [p["id"] for p in pool]
                    )
                    room["customPoolLabel"] = f"97-Player IPL Pool ({len(pool)} Players)"
                    room["updatedAt"] = int(time.time() * 1000)
                    MANAGER.save_all_to_disk()

            elif action == "START_AUCTION":
                ok, err = MANAGER.start_auction_unlocked(room)
                if not ok:
                    self._send_json(400, {"ok": False, "error": err})
                    return

            elif action == "PLACE_BID":
                ok, err = MANAGER.place_bid_unlocked(
                    room,
                    str(payload.get("bidderId") or ""),
                    payload.get("amount"),
                )
                if not ok:
                    self._send_json(400, {"ok": False, "error": err})
                    return

            elif action in ("RESUME_AUCTION", "RESUME_TIMER"):
                if room["phase"] in ("LIVE_AUCTION", "SOLD_SHOWCASE", "UNSOLD_SHOWCASE"):
                    MANAGER.resume_from_host_unlocked(room)

            elif action in ("SELL_PLAYER", "FORCE_SELL"):
                if room["phase"] == "LIVE_AUCTION":
                    ok, err = MANAGER.finalize_player_unlocked(room, False)
                    if not ok:
                        self._send_json(400, {"ok": False, "error": err})
                        return

            elif action == "MARK_UNSOLD":
                if room["phase"] == "LIVE_AUCTION":
                    ok, err = MANAGER.finalize_player_unlocked(room, True)
                    if not ok:
                        self._send_json(400, {"ok": False, "error": err})
                        return

            elif action == "SET_BASE_PRICE":
                ok, err = MANAGER.set_base_price_unlocked(room, payload.get("amount"))
                if not ok:
                    self._send_json(400, {"ok": False, "error": err})
                    return

            elif action == "CALL_GAVEL_WARNING":
                ok, err = MANAGER.call_gavel_warning_unlocked(room, payload.get("stage", 1))
                if not ok:
                    self._send_json(400, {"ok": False, "error": err})
                    return

            elif action == "NEXT_PLAYER":
                if room["phase"] in ("SOLD_SHOWCASE", "UNSOLD_SHOWCASE"):
                    MANAGER.advance_next_unlocked(room, payload.get("playerId"), payload.get("customBasePrice"))

            elif action == "STOP_AUCTION":
                ok, err = MANAGER.stop_auction_for_trading_unlocked(room)
                if not ok:
                    self._send_json(400, {"ok": False, "error": err})
                    return
                self._send_json(200, {
                    "ok": True,
                    "message": "Auction stopped — Trading Window is now OPEN!",
                    "room": MANAGER.public_room_unlocked(room),
                    "overview": MANAGER.overview_unlocked(),
                })
                return

            elif action == "RESUME_AUCTION_PHASE":
                ok, err = MANAGER.resume_auction_from_trading_unlocked(room)
                if not ok:
                    self._send_json(400, {"ok": False, "error": err})
                    return
                self._send_json(200, {
                    "ok": True,
                    "message": "Live Auction resumed!",
                    "room": MANAGER.public_room_unlocked(room),
                    "overview": MANAGER.overview_unlocked(),
                })
                return

            elif action == "FINISH_AUCTION":
                MANAGER.finish_auction_unlocked(room)
                self._send_json(200, {
                    "ok": True,
                    "message": "Trading closed — Final player lists locked!",
                    "room": MANAGER.public_room_unlocked(room),
                    "overview": MANAGER.overview_unlocked(),
                })
                return

            elif action == "PROPOSE_TRADE":
                ok, offer, err = MANAGER.propose_trade_unlocked(
                    room,
                    str(payload.get("fromBidderId") or ""),
                    str(payload.get("toBidderId") or ""),
                    payload.get("givePlayerIds") or [],
                    payload.get("wantPlayerIds") or [],
                    payload.get("cashDelta", 0.0),
                )
                if not ok:
                    self._send_json(400, {"ok": False, "error": err})
                    return
                self._send_json(200, {
                    "ok": True,
                    "message": f"Trade offer sent to {offer['toBidderName']}!",
                    "offer": offer,
                    "room": MANAGER.public_room_unlocked(room),
                    "overview": MANAGER.overview_unlocked(),
                })
                return

            elif action == "EXECUTE_DIRECT_TRADE":
                ok, record, err = MANAGER.execute_direct_trade_unlocked(
                    room,
                    str(payload.get("fromBidderId") or ""),
                    str(payload.get("toBidderId") or ""),
                    payload.get("givePlayerIds") or [],
                    payload.get("wantPlayerIds") or [],
                    payload.get("cashDelta", 0.0),
                )
                if not ok:
                    self._send_json(400, {"ok": False, "error": err})
                    return
                self._send_json(200, {
                    "ok": True,
                    "message": f"Trade completed between {record['fromBidderName']} & {record['toBidderName']}!",
                    "trade": record,
                    "room": MANAGER.public_room_unlocked(room),
                    "overview": MANAGER.overview_unlocked(),
                })
                return

            elif action == "ACCEPT_TRADE":
                ok, record, err = MANAGER.accept_trade_unlocked(
                    room,
                    str(payload.get("tradeId") or ""),
                    str(payload.get("actorBidderId") or ""),
                    bool(payload.get("isHost", False)),
                )
                if not ok:
                    self._send_json(400, {"ok": False, "error": err})
                    return
                self._send_json(200, {
                    "ok": True,
                    "message": f"Trade accepted! {record['fromBidderName']} & {record['toBidderName']} updated.",
                    "trade": record,
                    "room": MANAGER.public_room_unlocked(room),
                    "overview": MANAGER.overview_unlocked(),
                })
                return

            elif action in ("DECLINE_TRADE", "CANCEL_TRADE"):
                ok, err = MANAGER.remove_trade_offer_unlocked(room, str(payload.get("tradeId") or ""))
                if not ok:
                    self._send_json(400, {"ok": False, "error": err})
                    return
                msg = "Trade offer declined." if action == "DECLINE_TRADE" else "Trade offer cancelled."
                self._send_json(200, {
                    "ok": True,
                    "message": msg,
                    "room": MANAGER.public_room_unlocked(room),
                    "overview": MANAGER.overview_unlocked(),
                })
                return

            elif action == "QUEUE_MOVE":
                pid = payload.get("playerId")
                direction = payload.get("direction")
                min_idx = 1 if room["phase"] == "LIVE_AUCTION" else 0
                if pid in room["queueIds"]:
                    idx = room["queueIds"].index(pid)
                    target = idx - 1 if direction == "UP" else idx + 1
                    if idx >= min_idx and min_idx <= target < len(room["queueIds"]):
                        room["queueIds"][idx], room["queueIds"][target] = room["queueIds"][target], room["queueIds"][idx]
                        room["updatedAt"] = int(time.time() * 1000)
                        MANAGER.save_all_to_disk()

            elif action == "QUEUE_MAKE_NEXT":
                pid = payload.get("playerId")
                target = 1 if room["phase"] == "LIVE_AUCTION" else 0
                if pid in room["queueIds"]:
                    idx = room["queueIds"].index(pid)
                    if idx >= target:
                        room["queueIds"].pop(idx)
                        room["queueIds"].insert(target, pid)
                        room["manualOverrideNextId"] = pid
                        room["updatedAt"] = int(time.time() * 1000)
                        MANAGER.save_all_to_disk()

            elif action in ("QUEUE_BRING_NOW", "HOST_PUSH_PLAYER"):
                pid = payload.get("playerId")
                mode = str(payload.get("mode") or "LIVE").upper()
                ok, msg, pushed_live = MANAGER.host_push_player_unlocked(
                    room, pid, mode=mode, custom_base_price=payload.get("customBasePrice")
                )
                if not ok:
                    self._send_json(400, {"ok": False, "error": msg})
                    return
                self._send_json(200, {
                    "ok": True,
                    "message": msg,
                    "pushedLive": pushed_live,
                    "room": MANAGER.public_room_unlocked(room),
                    "overview": MANAGER.overview_unlocked(),
                })
                return

            elif action == "HOST_ADD_CUSTOM_PLAYER":
                ok, msg, pushed_live = MANAGER.host_add_custom_player_unlocked(
                    room,
                    payload.get("name"),
                    payload.get("role", "Batsman"),
                    payload.get("country", "India"),
                    payload.get("rating", 85),
                    str(payload.get("mode") or "LIVE").upper(),
                    payload.get("customBasePrice"),
                )
                if not ok:
                    self._send_json(400, {"ok": False, "error": msg})
                    return
                self._send_json(200, {
                    "ok": True,
                    "message": msg,
                    "pushedLive": pushed_live,
                    "room": MANAGER.public_room_unlocked(room),
                    "overview": MANAGER.overview_unlocked(),
                })
                return

            elif action == "REQUEUE_UNSOLD":
                pid = payload.get("playerId")
                if pid in room["unsoldIds"]:
                    room["unsoldIds"].remove(pid)
                    insert_at = 1 if room["phase"] == "LIVE_AUCTION" else 0
                    room["queueIds"].insert(insert_at, pid)
                    room["manualOverrideNextId"] = pid
                    if room["phase"] == "SUMMARY":
                        MANAGER.advance_next_unlocked(room)
                    else:
                        room["updatedAt"] = int(time.time() * 1000)
                        MANAGER.save_all_to_disk()
            else:
                self._send_json(400, {"ok": False, "error": "Unknown action"})
                return

            self._send_json(200, {
                "ok": True,
                "room": MANAGER.public_room_unlocked(room),
                "overview": MANAGER.overview_unlocked(),
            })


def start_http_server(preferred_port):
    """Bind cleanly with SO_REUSEADDR and automatically try next port if busy (iPad CodePad friendly)."""
    global ACTIVE_PORT, LAN_URL
    ports_to_try = [preferred_port] if os.environ.get("PORT") else list(range(preferred_port, preferred_port + 21)) + [0]
    last_err = None
    for port in ports_to_try:
        try:
            httpd = ReusableThreadingHTTPServer(("0.0.0.0", port), AuctionHTTPHandler)
            ACTIVE_PORT = httpd.server_address[1]
            LAN_URL = f"http://{get_lan_ip()}:{ACTIVE_PORT}"
            return httpd
        except OSError as exc:
            last_err = exc
    raise last_err


def main():
    t = threading.Thread(target=host_watchdog_loop, daemon=True)
    t.start()
    server = start_http_server(DEFAULT_PORT)
    print("=" * 62, flush=True)
    print("   IPL PLAYER AUCTION SERVER (iPad CodePad + Post-Auction Trading)", flush=True)
    print("=" * 62, flush=True)
    print(f"   Folder:      {BASE_DIR}", flush=True)
    print(f"   iPad Local:  http://localhost:{ACTIVE_PORT}", flush=True)
    print(f"   Friends LAN: {LAN_URL}", flush=True)
    print("   Press Stop / Ctrl+C to quit.", flush=True)
    print("=" * 62, flush=True)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nServer stopped cleanly.", flush=True)
        server.server_close()


if __name__ == "__main__":
    main()
