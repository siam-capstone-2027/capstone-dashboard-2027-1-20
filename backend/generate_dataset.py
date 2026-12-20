#!/usr/bin/env python3
"""Deterministic simulated patient dataset generator.

Creates a compact SQLite database. All people, contacts, doctors, medicines
and readings are simulated and anonymized. No real patient data is used.
"""
from __future__ import annotations

import argparse
import gzip
import hashlib
import json
import random
import shutil
import sqlite3
import statistics
from collections import Counter
from datetime import date, timedelta
from pathlib import Path

SEED = 20271220
FIRST = """Aarav Aisha Akash Aleya Amin Anika Arif Arman Asha Asif Ayesha Bilal Chandra Dalia
Emran Farhana Farid Fatema Habib Hafiz Halima Hasan Hasina Imran Iqbal Irene Jabbar Jalal Jamal
Jamila Kamal Kamrul Karim Khaleda Khadija Laila Latif Lutfur Mahmud Mahmuda Mamun Manik Mariam
Masud Maya Mizan Mohammad Mohsin Monir Mostafa Mousumi Munir Nadia Naim Nasir Nasrin Nazmul
Nilufa Nizam Nurul Omar Parveen Pavel Rabiul Rafiq Rahim Rahima Rahman Raihan Raju Rakib Rana
Rashed Rashida Rasel Rehana Reza Rezaul Rina Ripon Rita Robiul Rokeya Roman Rony Rosina Rubel
Ruhul Ruma Rumana Sabbir Sabina Sadia Saiful Sajid Sakib Salam Salma Samina Samir Sanjida
Sarwar Selina Shahid Shahina Shahjahan Shakil Shamsul Shanta Sharmin Shayla Shefali Shila Shirin
Siddiq Sima Simran Siraj Sohag Sohana Sohail Sumon Sumona Sunita Supriya Suraiya Surovi Sushil
Sushma Sushmita""".split()
LAST = """Ahmed Akter Alam Ali Amin Ansari Azad Aziz Barua Basu Begum Bhuiyan Biswas Bose
Chakraborty Chandra Chowdhury Das Datta Deb Dey Dutta Ferdous Gazi Ghosh Gomes Gupta Haque
Hasan Hossain Huda Huq Imam Islam Jahan Kabir Karim Khan Khatun Mahmud Majumder Malik Mamun
Mandal Mia Miah Mondal Molla Momen Mridha Mukherjee Munshi Murad Murmu Musa Mustafa Nabi Nag
Naha Nahar Nair Nandi Nasir Nath Nazir Nazrul Nessa Noman Noor Noyon Nur Nura Nuri Rahman
Rahim Rajib Rakib Rana Rani Rashed Rashid Rasel Ratan Roy Saha Sarkar Sen Sheikh Shikder Sikder Sinha Sultana Talukder Uddin Zaman""".split()
DISTRICTS = ["Dhaka", "Chattogram", "Khulna", "Rajshahi", "Barishal", "Sylhet", "Rangpur",
             "Mymensingh", "Cumilla", "Narayanganj", "Gazipur", "Tangail", "Bogura",
             "Jashore", "Kushtia", "Pabna", "Dinajpur", "Noakhali", "Cox's Bazar", "Jamalpur"]
SPECIALTIES = ["General Medicine", "Cardiology", "Neurology", "Orthopedics", "Diabetes and Endocrine",
               "Respiratory Medicine", "Geriatric Medicine", "Physical Medicine", "Nephrology", "Psychiatry"]
CONDITIONS = ["Hypertension", "Type 2 diabetes", "Asthma", "COPD", "Heart failure", "Stroke recovery",
              "Parkinson disease", "Osteoarthritis", "Chronic kidney disease", "Anemia",
              "Thyroid disorder", "Epilepsy", "Dementia screening follow-up", "Post-surgical mobility limitation",
              "Spinal cord injury", "Cerebral palsy", "Muscular weakness", "Chronic pain",
              "Vision impairment", "Hearing impairment"]
ALLERGIES = ["Penicillin", "Sulfa medicines", "Peanuts", "Shellfish", "Latex", "Dust", "Pollen", "No known allergy"]
MOBILITY = ["Independent", "Walking aid", "Manual wheelchair", "Powered wheelchair", "Bed-to-chair transfer support"]
RELATIONSHIPS = ["Son", "Daughter", "Spouse", "Brother", "Sister", "Father", "Mother", "Grandson", "Granddaughter", "Nephew", "Niece"]
MEDICINES = [
    ("Amlodipine", "5 mg", "Blood pressure"), ("Losartan", "50 mg", "Blood pressure"),
    ("Metformin", "500 mg", "Diabetes"), ("Gliclazide", "80 mg", "Diabetes"),
    ("Atorvastatin", "10 mg", "Cholesterol"), ("Aspirin", "75 mg", "Heart protection"),
    ("Salbutamol inhaler", "100 mcg", "Asthma relief"), ("Budesonide inhaler", "200 mcg", "Asthma control"),
    ("Levothyroxine", "50 mcg", "Thyroid"), ("Paracetamol", "500 mg", "Pain or fever"),
    ("Omeprazole", "20 mg", "Stomach acid"), ("Furosemide", "40 mg", "Fluid control"),
    ("Bisoprolol", "2.5 mg", "Heart rate"), ("Clopidogrel", "75 mg", "Heart protection"),
    ("Pregabalin", "75 mg", "Nerve pain"), ("Levodopa combination", "100/25 mg", "Parkinson symptoms"),
    ("Calcium and vitamin D", "500 mg/400 IU", "Bone support"), ("Ferrous sulfate", "200 mg", "Iron support"),
    ("Montelukast", "10 mg", "Asthma or allergy"), ("Cetirizine", "10 mg", "Allergy"),
]
SCHEDULES = [("08:00", "Morning"), ("08:00,20:00", "Morning and night"),
             ("13:00", "Midday"), ("20:00", "Night"), ("08:00,13:00,20:00", "Three times daily"),
             ("As directed", "As directed by doctor")]

SCHEMA = """
PRAGMA journal_mode=DELETE; PRAGMA synchronous=OFF; PRAGMA temp_store=MEMORY;
CREATE TABLE meta(key TEXT PRIMARY KEY, value TEXT NOT NULL);
CREATE TABLE doctors(id INTEGER PRIMARY KEY, public_id TEXT UNIQUE NOT NULL, name TEXT NOT NULL,
 specialty TEXT NOT NULL, hospital TEXT NOT NULL, district TEXT NOT NULL, email TEXT NOT NULL, phone_masked TEXT NOT NULL);
CREATE TABLE caregivers(id INTEGER PRIMARY KEY, public_id TEXT UNIQUE NOT NULL, name TEXT NOT NULL,
 district TEXT NOT NULL, email TEXT NOT NULL, phone_masked TEXT NOT NULL, training_level TEXT NOT NULL);
CREATE TABLE patients(id INTEGER PRIMARY KEY, public_id TEXT UNIQUE NOT NULL, name TEXT NOT NULL,
 age INTEGER NOT NULL, sex TEXT NOT NULL, blood_group TEXT NOT NULL, district TEXT NOT NULL,
 mobility TEXT NOT NULL, risk_level TEXT NOT NULL, condition_mask INTEGER NOT NULL, allergy_mask INTEGER NOT NULL,
 doctor_id INTEGER NOT NULL REFERENCES doctors(id), caregiver_id INTEGER NOT NULL REFERENCES caregivers(id),
 email TEXT NOT NULL, phone_masked TEXT NOT NULL, emergency_note TEXT NOT NULL,
 hr INTEGER NOT NULL, spo2 INTEGER NOT NULL, temp_c REAL NOT NULL, battery INTEGER NOT NULL,
 motion_status TEXT NOT NULL, connection_status TEXT NOT NULL, vitals_recorded_at TEXT NOT NULL);
CREATE TABLE relatives(id INTEGER PRIMARY KEY, public_id TEXT UNIQUE NOT NULL, patient_id INTEGER UNIQUE NOT NULL REFERENCES patients(id),
 name TEXT NOT NULL, relationship TEXT NOT NULL, email TEXT NOT NULL, phone_masked TEXT NOT NULL, alert_priority INTEGER NOT NULL);
CREATE TABLE medications(id INTEGER PRIMARY KEY, patient_id INTEGER NOT NULL REFERENCES patients(id),
 medicine TEXT NOT NULL, strength TEXT NOT NULL, purpose TEXT NOT NULL, schedule TEXT NOT NULL,
 schedule_label TEXT NOT NULL, prescriber_doctor_id INTEGER NOT NULL REFERENCES doctors(id),
 start_date TEXT NOT NULL, review_date TEXT NOT NULL, adherence_percent INTEGER NOT NULL, instruction TEXT NOT NULL);
CREATE TABLE telemetry(id INTEGER PRIMARY KEY, patient_id INTEGER NOT NULL REFERENCES patients(id),
 hr INTEGER, spo2 INTEGER, temp_c REAL, battery INTEGER, motion_status TEXT, connection_status TEXT,
 source TEXT NOT NULL, recorded_at TEXT NOT NULL);
CREATE INDEX idx_patients_doctor ON patients(doctor_id);
CREATE INDEX idx_patients_caregiver ON patients(caregiver_id);
CREATE INDEX idx_medications_patient ON medications(patient_id);
CREATE INDEX idx_telemetry_patient_time ON telemetry(patient_id, recorded_at);
"""


def masked_phone(rng: random.Random) -> str:
    return f"+8801{rng.randint(3,9)}******{rng.randint(10,99)}"


def person_name(rng: random.Random) -> str:
    return f"{rng.choice(FIRST)} {rng.choice(LAST)}"


def clamp(v: float, lo: float, hi: float) -> float:
    return max(lo, min(hi, v))


def generate(db_path: Path, count: int = 200_000, seed: int = SEED) -> dict:
    if count < 1:
        raise ValueError("count must be positive")
    db_path.parent.mkdir(parents=True, exist_ok=True)
    if db_path.exists():
        db_path.unlink()
    rng = random.Random(seed)
    doctor_count = max(20, min(2400, count // 83 or 20))
    caregiver_count = max(20, min(40_000, count // 5 or 20))
    con = sqlite3.connect(db_path)
    try:
        con.executescript(SCHEMA)
        doctors = []
        for i in range(1, doctor_count + 1):
            specialty = SPECIALTIES[(i - 1) % len(SPECIALTIES)]
            district = DISTRICTS[(i * 7) % len(DISTRICTS)]
            doctors.append((i, f"DOC-{i:05d}", f"Dr. {person_name(rng)}", specialty,
                            f"{district} Community Medical Centre (simulated)", district,
                            f"doctor{i:05d}@example.invalid", masked_phone(rng)))
        con.executemany("INSERT INTO doctors VALUES (?,?,?,?,?,?,?,?)", doctors)

        caregivers = []
        for i in range(1, caregiver_count + 1):
            caregivers.append((i, f"CG-{i:06d}", person_name(rng), DISTRICTS[(i * 11) % len(DISTRICTS)],
                               f"caregiver{i:06d}@example.invalid", masked_phone(rng),
                               rng.choice(["Basic", "Intermediate", "Advanced"])))
        con.executemany("INSERT INTO caregivers VALUES (?,?,?,?,?,?,?)", caregivers)

        condition_counts = Counter()
        risk_counts = Counter()
        sex_counts = Counter()
        ages: list[int] = []
        patient_batch, relative_batch, med_batch = [], [], []
        med_id = 0
        base_date = date(2026, 12, 20)
        for i in range(1, count + 1):
            # Older-skewed but broad simulated population.
            age = int(clamp(rng.gauss(58, 19), 5, 98))
            sex = rng.choices(["Female", "Male", "Other"], weights=[49, 50, 1])[0]
            n_conditions = rng.choices([0, 1, 2, 3, 4], weights=[12, 34, 31, 16, 7])[0]
            # Age-aware prevalence weights, sampled without replacement.
            weights = [18, 15, 8, 6, 5, 5, 3, 13, 5, 7, 8, 3, 4, 6, 2, 2, 5, 10, 7, 7]
            if age < 18:
                weights = [1, 2, 12, 1, 1, 1, 0.2, 1, 1, 6, 3, 5, 0.2, 3, 2, 8, 4, 3, 3, 3]
            elif age >= 65:
                weights = [24, 18, 7, 8, 8, 7, 5, 18, 7, 8, 9, 3, 8, 7, 2, 0.5, 7, 12, 12, 12]
            cond_idx = []
            pool = list(range(len(CONDITIONS)))
            for _ in range(n_conditions):
                pick = rng.choices(pool, weights=[weights[j] for j in pool])[0]
                cond_idx.append(pick); pool.remove(pick)
            mask = sum(1 << j for j in cond_idx)
            for j in cond_idx:
                condition_counts[CONDITIONS[j]] += 1
            allergy_idx = rng.sample(range(len(ALLERGIES) - 1), rng.choices([0, 1, 2], weights=[62, 30, 8])[0])
            allergy_mask = sum(1 << j for j in allergy_idx) if allergy_idx else 1 << (len(ALLERGIES) - 1)
            mobility = rng.choices(MOBILITY, weights=[34, 24, 22, 13, 7])[0]
            risk_score = n_conditions + (age >= 75) + (mobility in MOBILITY[3:]) + rng.choice([0, 0, 1])
            risk = "High" if risk_score >= 5 else "Moderate" if risk_score >= 3 else "Low"
            risk_counts[risk] += 1
            sex_counts[sex] += 1
            ages.append(age)
            hr = int(clamp(rng.gauss(76 + n_conditions * 2 + max(0, age - 70) * 0.15, 10), 45, 145))
            spo2 = int(clamp(rng.gauss(96.5 - (1.6 if 2 in cond_idx or 3 in cond_idx else 0) - n_conditions * 0.25, 1.7), 82, 100))
            temp = round(clamp(rng.gauss(36.7, 0.45), 34.8, 39.8), 1)
            battery = rng.randint(18, 100)
            motion = rng.choices(["Stationary", "Moving forward", "Turning left", "Turning right", "Stopped - obstacle ahead"],
                                 weights=[62, 18, 6, 6, 8])[0]
            connection = rng.choices(["Live Connection", "Connection Lost"], weights=[88, 12])[0]
            doctor_id = ((i * 37) % doctor_count) + 1
            caregiver_id = ((i * 17) % caregiver_count) + 1
            patient_batch.append((
                i, f"PAT-{i:06d}", person_name(rng), age, sex,
                rng.choices(["O+", "A+", "B+", "AB+", "O-", "A-", "B-", "AB-"], weights=[32, 24, 28, 7, 4, 3, 1.5, 0.5])[0],
                DISTRICTS[(i * 13) % len(DISTRICTS)], mobility, risk, mask, allergy_mask,
                doctor_id, caregiver_id, f"patient{i:06d}@example.invalid", masked_phone(rng),
                rng.choice(["Call relative first", "Call caregiver first", "Doctor review if alert repeats",
                            "Keep wheelchair stopped during urgent alert", "Family update only when requested"]),
                hr, spo2, temp, battery, motion, connection,
                f"2026-12-20T{rng.randint(0,23):02d}:{rng.randint(0,59):02d}:00+06:00"))
            relative_batch.append((i, f"REL-{i:06d}", i, person_name(rng), rng.choice(RELATIONSHIPS),
                                   f"relative{i:06d}@example.invalid", masked_phone(rng), rng.randint(1, 3)))
            med_count = rng.choices([0, 1, 2, 3, 4], weights=[8, 28, 34, 21, 9])[0]
            condition_meds = {0:[0,1,12],1:[2,3],2:[6,7,18],3:[6,7],4:[11,12,1],5:[5,13,4],
                              6:[15],7:[9,16],8:[11,17],9:[17],10:[8],11:[14],17:[9,14],2+16:[19]}
            preferred = []
            for j in cond_idx:
                preferred += condition_meds.get(j, [])
            preferred = list(dict.fromkeys(preferred))
            rng.shuffle(preferred)
            chosen = preferred[:med_count]
            if len(chosen) < med_count:
                rest = [j for j in range(len(MEDICINES)) if j not in chosen]
                chosen += rng.sample(rest, med_count - len(chosen))
            for medicine, strength, purpose in [MEDICINES[j] for j in chosen]:
                med_id += 1
                schedule, label = rng.choice(SCHEDULES)
                start = base_date - timedelta(days=rng.randint(7, 720))
                review = base_date + timedelta(days=rng.randint(7, 180))
                med_batch.append((med_id, i, medicine, strength, purpose, schedule, label, doctor_id,
                                  start.isoformat(), review.isoformat(), rng.randint(55, 100),
                                  "Take only as prescribed. AI must not change dose."))
            if len(patient_batch) >= 5000:
                con.executemany("INSERT INTO patients VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)", patient_batch)
                con.executemany("INSERT INTO relatives VALUES (?,?,?,?,?,?,?,?)", relative_batch)
                con.executemany("INSERT INTO medications VALUES (?,?,?,?,?,?,?,?,?,?,?,?)", med_batch)
                patient_batch.clear(); relative_batch.clear(); med_batch.clear()
        if patient_batch:
            con.executemany("INSERT INTO patients VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)", patient_batch)
            con.executemany("INSERT INTO relatives VALUES (?,?,?,?,?,?,?,?)", relative_batch)
            con.executemany("INSERT INTO medications VALUES (?,?,?,?,?,?,?,?,?,?,?,?)", med_batch)

        meta = {
            "dataset_name": "Simulated wheelchair patient dataset",
            "simulated": "true", "real_patients": "0", "seed": str(seed),
            "patient_count": str(count), "generated_for": "AIUB capstone Group 2027.1.20 dashboard demo",
            "privacy": "Anonymized simulated names; example.invalid emails; masked phones",
            "clinical_limit": "Screening and workflow demo only; not diagnosis or prescription",
        }
        con.executemany("INSERT INTO meta VALUES (?,?)", meta.items())
        con.commit()
        counts = {t: con.execute(f"SELECT COUNT(*) FROM {t}").fetchone()[0]
                  for t in ["patients", "doctors", "caregivers", "relatives", "medications"]}
        con.execute("VACUUM")
        con.commit()
    finally:
        con.close()
    summary = {
        "simulated": True, "real_patients": 0, "seed": seed, "counts": counts,
        "age": {"min": min(ages), "max": max(ages), "mean": round(statistics.mean(ages), 2),
                "median": statistics.median(ages)},
        "sex": dict(sex_counts), "risk_level": dict(risk_counts),
        "conditions": dict(condition_counts.most_common()),
        "privacy": "Anonymized simulated names; example.invalid emails; masked phones.",
        "clinical_limit": "Screening and workflow demo only; not diagnosis or prescription.",
    }
    return summary


def sha256(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(1024 * 1024), b""):
            h.update(chunk)
    return h.hexdigest()


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--count", type=int, default=200_000)
    ap.add_argument("--seed", type=int, default=SEED)
    ap.add_argument("--db", type=Path, default=Path(__file__).parent / "data" / "patients.sqlite3")
    ap.add_argument("--gzip", action="store_true", help="Also write .gz and remove uncompressed DB")
    args = ap.parse_args()
    summary = generate(args.db, args.count, args.seed)
    summary["database_bytes"] = args.db.stat().st_size
    summary["database_sha256"] = sha256(args.db)
    if args.gzip:
        gz = args.db.with_suffix(args.db.suffix + ".gz")
        with args.db.open("rb") as src, gzip.open(gz, "wb", compresslevel=9) as dst:
            shutil.copyfileobj(src, dst, length=1024 * 1024)
        summary["compressed_file"] = gz.name
        summary["compressed_bytes"] = gz.stat().st_size
        summary["compressed_sha256"] = sha256(gz)
        args.db.unlink()
    out = args.db.parent / "summary.json"
    out.write_text(json.dumps(summary, indent=2), encoding="utf-8")
    print(json.dumps(summary, indent=2))


if __name__ == "__main__":
    main()
