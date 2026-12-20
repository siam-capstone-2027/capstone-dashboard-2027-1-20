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
# Realistic Bangladeshi naming pools. Combinations are synthetic and anonymized.
MUSLIM_MALE_GIVEN = """Abdul Abul Ahsan Akhtar Alamgir Aminul Anisur Ariful Asaduzzaman Aslam Atiqur Azharul Badrul Belal Delwar Didar Emdadul Enamul Farid Faruque Fazlul Firoz Golam Habibur Harunur Hasan Helal Humayun Ibrahim Imran Iqbal Jahangir Jahid Jamal Jamil Jasim Kamrul Khalilur Khorshed Lutfur Mahbubur Mahfuzur Mahmudul Mamunur Manjurul Masudur Mizanur Mohiuddin Mokhlesur Monir Monirul Mostafizur Mozammel Mukhlesur Munir Muntasir Murad Mustafizur Nasir Nazmul Nazrul Nizam Omar Rahat Raihan Raju Rakibul Rana Rezaul Ripon Robiul Roman Rony Rubel Ruhul Saiful Sajidul Sakib Salauddin Salim Sanwar Sarwar Selim Shafiqul Shah Shahadat Shahin Shahinur Shahjahan Shakil Shamsul Shariful Shawkat Siddiqur Sirajul Sohag Sohel Sumon Tanvir Tarikul Touhidul Tuhin Zahid Zakir Ziaur Emran Naim Sajid Tamim Arman Biplob Dipu Faisal Galib Himel Jubayer Kawser Limon Mehedi Nayeem Ovi Palash Rifat Shanto Turjo Yeasin""".split()
MUSLIM_MALE_MIDDLE = """Bashar Hashem Kalam Habib Hossain Amin Islam Ahmed Mahmud Hasan Uddin Khalil Alam Mia Reza Chowdhury Khan""".split()
MUSLIM_MALE_SURNAME = """Ahmed Alam Amin Azad Bhuiyan Chowdhury Gazi Hasan Hossain Huda Imam Islam Khan Mahmud Mamun Mia Miah Mondal Molla Momen Munshi Murad Mustafa Nabi Rana Rasel Sheikh Shikder Sikder Talukder Uddin Zaman Mandal Nag""".split()
MUSLIM_FEMALE_GIVEN = """Afsana Aklima Aleya Amena Amina Anika Anowara Arifa Asma Ayesha Bilkis Dilara Fahmida Farhana Farida Fatema Ferdousi Firoza Habiba Hasina Hosneara Humaira Jahanara Jamila Jannatul Jesmin Jharna Kamrunnahar Khadija Khaleda Kulsum Laila Lipi Mahfuza Mahmuda Maksuda Mamtaj Manjuara Marufa Masuda Masuma Meherun Mina Minara Momtaz Monira Monowara Morium Mousumi Nadia Nahida Nasima Nasrin Nazma Naznin Nilufa Nipa Nusrat Parul Parvin Pinky Poly Rabeya Rajia Razia Rehana Rina Rokeya Rosina Rozina Rubina Ruma Rumana Sabina Sadia Sahina Sanjida Selina Shahanara Shahina Shahnaz Shamsun Sharmin Shayla Shefali Shilpi Shirin Sonia Sufia Sultana Sumaiya Sumona Suraiya Tahmina Tania Taslima Yasmin Farzana Shamima Sohana Mariam""".split()
MUSLIM_FEMALE_ENDING = ["Akter", "Begum", "Khatun", "Parvin", "Sultana", "Nahar", "Jahan", "Yasmin"]
HINDU_MALE_GIVEN = """Anil Babul Bikash Biplab Debashish Dipankar Gopal Haripada Krishna Narayan Nirmal
Parimal Pradip Ratan Sanjay Subhash Sunil Tapas Uttam Amal Ashok Barun Bimal Binoy Bishnu
Chandan Debabrata Dilip Dulal Gautam Gobinda Gouranga Haradhan Haridas Himangshu Jagadish
Jiban Kanai Kartik Keshab Kishore Madan Madhab Manoranjan Mihir Milon Mohon Nandalal
Narendra Nikhil Nimai Nitai Nripen Pankaj Paresh Pijush Prabir Pranab Prasanta Probir
Rabindra Raghunath Rajen Rajendra Rajib Rakhal Ramkrishna Ranjan Ranjit Rathin Ratin
Sachin Sadhan Samaran Sanat Sanatan Sankar Santosh Saptarshi Saral Sarat
Sashi Satya Satyajit Satyanarayan Satyaranjan Satyendra Satyendranath""".split()
HINDU_FEMALE_GIVEN = """Anjali Anita Archana Bina Champa Dipali Geeta Jaya Kajal Kalpana Lakshmi Mala
Mamata Manju Maya Mita Namita Nandita Nirmala Padma Parul Pinki Poly Pratima Purnima Pushpa
Radha Ranjana Ratna Rekha Rina Rita Sabita Sandhya Sanjukta Saraswati Savitri Shanti Shefali
Shila Shilpi Shova Shrabani Sima Soma Sonia Suchitra Sudha Sujata Sumana Sumita Sunita
Supriya Swapna Tapasi Uma Urmila Usha Alpana Anima Anjana Aparna Arati Arpana Asha
Bandana Basanti Bela Bharati Bithi Chaitali Chaitra Chaitri Chaitrika Chaitrini Chaitriya""".split()
HINDU_SURNAME = """Das Saha Sarkar Roy Biswas Mondal Barua Chakraborty Ghosh Dey Sen Pal Nath Deb
Dutta Bose Guha Mitra Nandi Basu Datta Gupta Mukherjee Sinha""".split()
CHRISTIAN_MALE_GIVEN = """Albert Alfred Andrew Anthony Augustine Benedict Charles Christopher Daniel David
Dominic Edward Emmanuel Francis George Henry James John Joseph Lawrence Martin Michael Nicholas
Patrick Paul Peter Philip Richard Robert Samuel Sebastian Simon Stephen Thomas Victor Vincent William""".split()
CHRISTIAN_FEMALE_GIVEN = """Agnes Alice Angela Anna Annie Barbara Bernadette Catherine Cecilia Christina Clara
Dorothy Elizabeth Emily Esther Florence Grace Helen Irene Jane Janet Jennifer Jessica Josephine
Julia Juliana Karen Laura Lilian Linda Lucy Lydia Margaret Maria Marian Marie Martha Mary
Matilda Monica Nancy Patricia Pauline Philomena Rachel Rebecca Regina Rita Rose Rosemary Ruth
Sarah Shirley Sophia Stella Susan Sylvia Teresa Theresa Veronica Victoria Violet Virginia Winifred""".split()
CHRISTIAN_SURNAME = ["Gomes", "Rozario", "D'Costa", "Pereira", "Dias", "Baroi", "Biswas", "Mondal", "Sarkar", "Roy"]
BUDDHIST_MALE_GIVEN = ["Aung Kyaw", "Kyaw Hla", "Kyaw Sein", "Kyaw Win", "Maung Hla", "Maung Kyaw",
    "Maung Sein", "Maung Win", "Mong Hla", "Mong Kyaw", "Mong Raj", "Mong Sein", "Mong Win",
    "Nanda Lal", "Nanda Raj", "Raj Kumar", "Ratan Lal", "Sadhan Lal", "Sadhan Raj", "Sein Hla",
    "Sein Kyaw", "Sein Win", "Shanti Lal", "Shanti Raj", "Sujit Kumar", "Sumon Lal", "Sumon Raj",
    "U Hla", "U Kyaw", "U Sein", "U Win", "Win Hla", "Win Kyaw", "Win Sein"]
BUDDHIST_FEMALE_GIVEN = ["Aye Chan", "Aye Hla", "Aye Kyaw", "Aye Sein", "Aye Win", "Chan Hla",
    "Chan Kyaw", "Chan Sein", "Chan Win", "Hla Chan", "Hla Kyaw", "Hla Sein", "Hla Win",
    "Kyaw Chan", "Kyaw Hla", "Kyaw Sein", "Kyaw Win", "Ma Chan", "Ma Hla", "Ma Kyaw", "Ma Sein",
    "Ma Win", "Mala Rani", "Mita Rani", "Nanda Rani", "Rani Bala", "Ratan Rani", "Sein Chan",
    "Sein Hla", "Sein Kyaw", "Sein Win", "Shanti Rani", "Sima Rani", "Sumona Rani", "Win Chan",
    "Win Hla", "Win Kyaw", "Win Sein"]
BUDDHIST_SURNAME = ["Barua", "Chakma", "Marma", "Mro", "Tripura"]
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
# medicine, strengths, purpose, matched condition indexes, schedule, label, instruction
MEDICINES = [
    ("Amlodipine", ["5 mg", "10 mg"], "Hypertension", [0], "08:00", "Morning after breakfast", "Take at the same time each morning. Do not change dose without doctor advice."),
    ("Losartan", ["50 mg", "100 mg"], "Hypertension", [0, 4, 8], "08:00", "Morning after breakfast", "Take in the morning. Report dizziness or swelling to the doctor."),
    ("Metformin", ["500 mg", "850 mg"], "Type 2 diabetes", [1], "08:00,20:00", "Morning and night with food", "Take with food to reduce stomach upset. Do not change dose without doctor advice."),
    ("Gliclazide", ["40 mg", "80 mg"], "Type 2 diabetes", [1], "08:00", "Morning with breakfast", "Take with breakfast. Watch for sweating, shaking or unusual hunger."),
    ("Atorvastatin", ["10 mg", "20 mg"], "Cholesterol control after stroke or heart risk", [4, 5], "20:00", "Night after dinner", "Take at night. Report unusual muscle pain to the doctor."),
    ("Aspirin", ["75 mg"], "Stroke or heart protection", [4, 5], "08:00", "Morning after breakfast", "Take after food. Report black stool, vomiting blood or unusual bleeding."),
    ("Salbutamol inhaler", ["100 mcg per puff"], "Asthma or COPD relief", [2, 3], "As needed", "Relief inhaler when breathless", "Use only as directed for breathlessness. Seek urgent care if relief is poor."),
    ("Budesonide inhaler", ["200 mcg per puff"], "Asthma or COPD control", [2, 3], "08:00,20:00", "Morning and night", "Rinse mouth after use. This is a preventer inhaler, not a relief inhaler."),
    ("Levothyroxine", ["25 mcg", "50 mcg", "75 mcg"], "Thyroid disorder", [10], "06:30", "Early morning before breakfast", "Take on an empty stomach and wait before breakfast as directed."),
    ("Paracetamol", ["500 mg"], "Pain or fever", [7, 13, 17], "As needed", "When pain or fever occurs", "Do not exceed the prescribed daily limit. Avoid extra paracetamol in other medicines."),
    ("Omeprazole", ["20 mg"], "Stomach acid protection", [5, 17], "07:30", "Morning before breakfast", "Take before breakfast. Long-term use needs doctor review."),
    ("Furosemide", ["20 mg", "40 mg"], "Heart failure fluid control", [4, 8], "08:00", "Morning after breakfast", "Morning use reduces night urination. Report severe dizziness or dehydration."),
    ("Bisoprolol", ["2.5 mg", "5 mg"], "Heart failure or fast heart rate", [0, 4], "08:00", "Morning after breakfast", "Do not stop suddenly without doctor advice. Report very slow pulse or dizziness."),
    ("Clopidogrel", ["75 mg"], "Stroke or heart protection", [4, 5], "08:00", "Morning after breakfast", "Report unusual bleeding or bruising. Tell doctors before surgery or dental work."),
    ("Pregabalin", ["50 mg", "75 mg"], "Nerve pain", [14, 17], "20:00", "Night after dinner", "May cause sleepiness. Avoid driving if drowsy and do not stop suddenly."),
    ("Levodopa/Carbidopa", ["100/25 mg"], "Parkinson disease symptoms", [6], "08:00,13:00,20:00", "Three times daily", "Take at fixed times. Do not stop suddenly without doctor advice."),
    ("Calcium and vitamin D", ["500 mg/400 IU"], "Bone support", [7, 13, 15], "13:00", "Midday with food", "Take with food. Keep separate from thyroid medicine."),
    ("Ferrous sulfate", ["200 mg"], "Iron-deficiency anemia support", [9], "08:00", "Morning with food if stomach upset", "Dark stool can occur. Keep away from tea and calcium around the dose."),
    ("Montelukast", ["10 mg"], "Asthma control", [2], "20:00", "Night after dinner", "Take at night. Report unusual mood or sleep change."),
    ("Cetirizine", ["10 mg"], "Allergy symptoms", [2], "20:00", "Night when allergy symptoms occur", "May cause sleepiness in some people."),
    ("Levetiracetam", ["250 mg", "500 mg"], "Epilepsy seizure prevention", [11], "08:00,20:00", "Morning and night", "Take at fixed times. Do not stop suddenly without doctor advice."),
    ("Donepezil", ["5 mg", "10 mg"], "Dementia follow-up", [12], "20:00", "Night after dinner", "Take at night unless the doctor advises morning use. Report fainting or slow pulse."),
    ("Tiotropium inhaler", ["18 mcg capsule"], "COPD control", [3], "08:00", "Morning inhalation", "Use the inhaler device as trained. Do not swallow the capsule."),
    ("Baclofen", ["10 mg"], "Muscle stiffness", [14, 15, 16], "08:00,20:00", "Morning and night", "May cause sleepiness or weakness. Do not stop suddenly."),
    ("Vitamin D3", ["1000 IU"], "Vitamin D support", [7, 13], "13:00", "Midday with food", "Take with food. Long-term dose needs doctor review."),
    ("Folic acid", ["5 mg"], "Folate support in anemia", [9, 8], "08:00", "Morning after breakfast", "Take in the morning. Tell the doctor about all other medicines."),
    ("Dapagliflozin", ["10 mg"], "Type 2 diabetes or heart failure", [1, 4, 8], "08:00", "Morning after breakfast", "Drink fluids as advised. Report burning urination or dehydration."),
    ("Spironolactone", ["25 mg"], "Heart failure", [4], "08:00", "Morning after breakfast", "Needs blood test review. Report dizziness, swelling or reduced urine."),
]
CONDITION_SPECIALTY = {0:"General Medicine",1:"Diabetes and Endocrine",2:"Respiratory Medicine",
    3:"Respiratory Medicine",4:"Cardiology",5:"Neurology",6:"Neurology",7:"Orthopedics",
    8:"Nephrology",9:"General Medicine",10:"Diabetes and Endocrine",11:"Neurology",
    12:"Geriatric Medicine",13:"Physical Medicine",14:"Physical Medicine",15:"Physical Medicine",
    16:"Physical Medicine",17:"Physical Medicine",18:"Geriatric Medicine",19:"Geriatric Medicine"}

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
CREATE TABLE prescriptions(id INTEGER PRIMARY KEY, patient_id INTEGER NOT NULL REFERENCES patients(id), doctor_id INTEGER NOT NULL REFERENCES doctors(id), condition_text TEXT NOT NULL, issued_date TEXT NOT NULL, review_date TEXT NOT NULL, status TEXT NOT NULL, source TEXT NOT NULL, confidence REAL NOT NULL);
CREATE TABLE telemetry(id INTEGER PRIMARY KEY, patient_id INTEGER NOT NULL REFERENCES patients(id),
 hr INTEGER, spo2 INTEGER, temp_c REAL, battery INTEGER, motion_status TEXT, connection_status TEXT,
 source TEXT NOT NULL, recorded_at TEXT NOT NULL);
CREATE INDEX idx_patients_doctor ON patients(doctor_id);
CREATE INDEX idx_patients_caregiver ON patients(caregiver_id);
CREATE INDEX idx_medications_patient ON medications(patient_id);
CREATE INDEX idx_prescriptions_patient ON prescriptions(patient_id);
CREATE INDEX idx_telemetry_patient_time ON telemetry(patient_id, recorded_at);
"""


def masked_phone(rng: random.Random) -> str:
    return f"+8801{rng.randint(3,9)}******{rng.randint(10,99)}"


def community(rng: random.Random) -> str:
    return rng.choices(["Muslim", "Hindu", "Christian", "Buddhist"], weights=[91, 8, 0.6, 0.4])[0]


def person_name(rng: random.Random, sex: str | None = None, community_name: str | None = None) -> str:
    sex = sex if sex in ("Male", "Female") else rng.choice(["Male", "Female"])
    community_name = community_name or community(rng)
    if community_name == "Muslim":
        if sex == "Male":
            style = rng.random()
            given = rng.choice(MUSLIM_MALE_GIVEN)
            middle = rng.choice([x for x in MUSLIM_MALE_MIDDLE if x != given])
            surname = rng.choice([x for x in MUSLIM_MALE_SURNAME if x not in (given, middle)])
            if style < 0.34:
                return f"Md. {given} {surname}"
            if style < 0.52:
                return f"Mohammad {given} {surname}"
            if style < 0.82:
                return f"{given} {middle}"
            return f"{given} {middle} {surname}"
        prefix = "Mst. " if rng.random() < 0.28 else ""
        given = rng.choice(MUSLIM_FEMALE_GIVEN)
        ending = rng.choice([x for x in MUSLIM_FEMALE_ENDING if x != given])
        return f"{prefix}{given} {ending}"
    if community_name == "Hindu":
        if sex == "Male":
            middle = rng.choice(["Chandra", "Kumar", ""])
            return " ".join(x for x in [rng.choice(HINDU_MALE_GIVEN), middle, rng.choice(HINDU_SURNAME)] if x)
        return f"{rng.choice(HINDU_FEMALE_GIVEN)} Rani {rng.choice(HINDU_SURNAME)}"
    if community_name == "Christian":
        given = rng.choice(CHRISTIAN_MALE_GIVEN if sex == "Male" else CHRISTIAN_FEMALE_GIVEN)
        return f"{given} {rng.choice(CHRISTIAN_SURNAME)}"
    given = rng.choice(BUDDHIST_MALE_GIVEN if sex == "Male" else BUDDHIST_FEMALE_GIVEN)
    return f"{given} {rng.choice(BUDDHIST_SURNAME)}"


def relative_name(rng: random.Random, patient_name: str, relationship: str, community_name: str) -> str:
    sex = "Female" if relationship in ("Daughter", "Sister", "Mother", "Granddaughter", "Niece") else "Male"
    if relationship == "Spouse":
        sex = rng.choice(["Male", "Female"])
    name = person_name(rng, sex, community_name)
    surname = patient_name.split()[-1]
    if rng.random() < 0.72 and surname not in ("Begum", "Khatun", "Akter", "Sultana", "Parvin", "Nahar", "Jahan", "Yasmin", "Rani"):
        parts = name.split()
        if surname not in parts and parts[-1] not in ("Begum", "Khatun", "Akter", "Sultana", "Parvin", "Nahar", "Jahan", "Yasmin", "Rani"):
            name = " ".join(parts[:-1] + [surname])
    return name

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
            doctors.append((i, f"DOC-{i:05d}", f"Dr. {person_name(rng, rng.choice(['Female', 'Male']))}", specialty,
                            f"{district} Medical College Hospital (simulated)" if district in ("Dhaka","Chattogram","Khulna","Rajshahi","Barishal","Sylhet","Rangpur","Mymensingh") else f"{district} General Hospital (simulated)", district,
                            f"doctor{i:05d}@example.invalid", masked_phone(rng)))
        con.executemany("INSERT INTO doctors VALUES (?,?,?,?,?,?,?,?)", doctors)
        doctors_by_specialty = {sp: [d[0] for d in doctors if d[3] == sp] for sp in SPECIALTIES}

        caregivers = []
        for i in range(1, caregiver_count + 1):
            caregivers.append((i, f"CG-{i:06d}", person_name(rng, rng.choice(["Female", "Male"])), DISTRICTS[(i * 11) % len(DISTRICTS)],
                               f"caregiver{i:06d}@example.invalid", masked_phone(rng),
                               rng.choice(["Basic", "Intermediate", "Advanced"])))
        con.executemany("INSERT INTO caregivers VALUES (?,?,?,?,?,?,?)", caregivers)

        condition_counts = Counter()
        risk_counts = Counter()
        sex_counts = Counter()
        ages: list[int] = []
        patient_batch, relative_batch, med_batch, prescription_batch = [], [], [], []
        med_id = 0
        base_date = date(2026, 12, 20)
        for i in range(1, count + 1):
            # Older-skewed but broad simulated population.
            age = int(clamp(rng.gauss(59, 17), 18, 98))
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
            preferred_specialty = CONDITION_SPECIALTY[cond_idx[0]] if cond_idx and rng.random() < 0.78 else "General Medicine"
            specialty_doctors = doctors_by_specialty[preferred_specialty]
            doctor_id = specialty_doctors[(i * 37) % len(specialty_doctors)]
            caregiver_id = ((i * 17) % caregiver_count) + 1
            patient_community = community(rng)
            patient_name = person_name(rng, sex, patient_community)
            patient_batch.append((
                i, f"PAT-{i:06d}", patient_name, age, sex,
                rng.choices(["O+", "A+", "B+", "AB+", "O-", "A-", "B-", "AB-"], weights=[32, 24, 28, 7, 4, 3, 1.5, 0.5])[0],
                DISTRICTS[(i * 13) % len(DISTRICTS)], mobility, risk, mask, allergy_mask,
                doctor_id, caregiver_id, f"patient{i:06d}@example.invalid", masked_phone(rng),
                rng.choice(["Call relative first", "Call caregiver first", "Doctor review if alert repeats",
                            "Keep wheelchair stopped during urgent alert", "Family update only when requested"]),
                hr, spo2, temp, battery, motion, connection,
                f"2026-12-20T{rng.randint(0,23):02d}:{rng.randint(0,59):02d}:00+06:00"))
            if age < 35:
                relationship = rng.choices(["Spouse", "Father", "Mother", "Brother", "Sister"], weights=[30, 20, 25, 12, 13])[0]
            elif age < 60:
                relationship = rng.choices(["Spouse", "Son", "Daughter", "Brother", "Sister", "Father", "Mother"], weights=[34, 20, 22, 7, 7, 4, 6])[0]
            else:
                relationship = rng.choices(["Spouse", "Son", "Daughter", "Grandson", "Granddaughter", "Nephew", "Niece"], weights=[24, 27, 29, 7, 8, 2, 3])[0]
            relative_batch.append((i, f"REL-{i:06d}", i, relative_name(rng, patient_name, relationship, patient_community), relationship,
                                   f"relative{i:06d}@example.invalid", masked_phone(rng), rng.randint(1, 3)))
            # Medicines are selected only from recorded conditions. No random
            # unrelated filler medicine is added.
            allergy_names = {ALLERGIES[j] for j in allergy_idx}
            candidates = []
            for med in MEDICINES:
                if not set(med[3]) & set(cond_idx):
                    continue
                if med[0] == "Gliclazide" and "Sulfa medicines" in allergy_names:
                    continue
                if med[0] == "Bisoprolol" and (2 in cond_idx or 3 in cond_idx):
                    continue
                if med[0] == "Metformin" and 8 in cond_idx and rng.random() < 0.65:
                    continue
                if med[0] in ("Aspirin", "Clopidogrel") and any(x[0] in ("Aspirin", "Clopidogrel") for x in candidates) and rng.random() < 0.8:
                    continue
                candidates.append(med)
            rng.shuffle(candidates)
            # Keep the most condition-specific medicines first, then cap polypharmacy.
            candidates.sort(key=lambda med: min(cond_idx.index(j) for j in med[3] if j in cond_idx))
            if not cond_idx:
                candidates = [next(m for m in MEDICINES if m[0] == "Vitamin D3")] if rng.random() < 0.12 else []
            med_cap = rng.choices([0, 1, 2, 3, 4], weights=[4, 24, 36, 25, 11])[0]
            chosen = candidates[:med_cap]
            if chosen:
                prescription_batch.append((i, i, doctor_id, ", ".join(CONDITIONS[j] for j in cond_idx) or "General follow-up", (base_date-timedelta(days=30)).isoformat(), (base_date+timedelta(days=90)).isoformat(), "verified_simulated_doctor_prescription", "simulated_doctor", 1.0))
            for medicine, strengths, purpose, matched, schedule, label, instruction in chosen:
                med_id += 1
                strength = rng.choice(strengths)
                start = base_date - timedelta(days=rng.randint(7, 720))
                review = base_date + timedelta(days=rng.randint(14, 180))
                med_batch.append((med_id, i, medicine, strength, purpose, schedule, label, doctor_id,
                                  start.isoformat(), review.isoformat(), rng.randint(55, 100), instruction))
            if len(patient_batch) >= 5000:
                con.executemany("INSERT INTO patients VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)", patient_batch)
                con.executemany("INSERT INTO relatives VALUES (?,?,?,?,?,?,?,?)", relative_batch)
                con.executemany("INSERT INTO medications VALUES (?,?,?,?,?,?,?,?,?,?,?,?)", med_batch)
                con.executemany("INSERT INTO prescriptions VALUES (?,?,?,?,?,?,?,?,?)", prescription_batch)
                patient_batch.clear(); relative_batch.clear(); med_batch.clear(); prescription_batch.clear()
        if patient_batch:
            con.executemany("INSERT INTO patients VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)", patient_batch)
            con.executemany("INSERT INTO relatives VALUES (?,?,?,?,?,?,?,?)", relative_batch)
            con.executemany("INSERT INTO medications VALUES (?,?,?,?,?,?,?,?,?,?,?,?)", med_batch)
            con.executemany("INSERT INTO prescriptions VALUES (?,?,?,?,?,?,?,?,?)", prescription_batch)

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
                  for t in ["patients", "doctors", "caregivers", "relatives", "medications", "prescriptions"]}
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
        "name_style": "Realistic Bangladeshi Muslim, Hindu, Christian and Buddhist name combinations; synthetic and anonymized.",
        "medication_matching": "Medicines selected only from recorded conditions with medicine-specific schedules and instructions.",
    }
    return summary


def export_sample(db_path: Path, summary: dict, limit: int = 10) -> dict:
    """Export a small decoded sample for dashboard use and verification."""
    con = sqlite3.connect(db_path)
    con.row_factory = sqlite3.Row
    try:
        integrity = con.execute("PRAGMA integrity_check").fetchone()[0]
        rows = con.execute("""
            SELECT p.*, d.public_id doctor_public_id, d.name doctor_name,
                   d.specialty doctor_specialty, d.hospital doctor_hospital,
                   c.public_id caregiver_public_id, c.name caregiver_name,
                   r.public_id relative_public_id, r.name relative_name,
                   r.relationship relative_relationship
            FROM patients p
            JOIN doctors d ON d.id=p.doctor_id
            JOIN caregivers c ON c.id=p.caregiver_id
            JOIN relatives r ON r.patient_id=p.id
            ORDER BY p.id LIMIT ?""", (limit,)).fetchall()
        patients = []
        for row in rows:
            item = dict(row)
            mask = item.pop("condition_mask"); amask = item.pop("allergy_mask")
            item["conditions"] = [CONDITIONS[j] for j in range(len(CONDITIONS)) if mask & (1 << j)]
            item["allergies"] = [ALLERGIES[j] for j in range(len(ALLERGIES)) if amask & (1 << j)]
            item["medications"] = [dict(m) for m in con.execute("""
                SELECT medicine, strength, purpose, schedule, schedule_label,
                       adherence_percent, review_date, instruction
                FROM medications WHERE patient_id=? ORDER BY id""", (item["id"],))]
            item["simulated"] = True
            patients.append(item)
    finally:
        con.close()
    return {"simulated": True, "real_patients": 0,
            "note": f"Small deterministic sample only. Full {summary['counts']['patients']}-patient dataset stays in backend SQLite and is queried by API.",
            "counts": summary["counts"], "integrity_check": integrity, "patients": patients}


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
    sample = export_sample(args.db, summary)
    summary["integrity_check"] = sample["integrity_check"]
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
    dashboard_data = Path(__file__).parent.parent / "data"
    dashboard_data.mkdir(parents=True, exist_ok=True)
    (dashboard_data / "summary.json").write_text(json.dumps(summary, indent=2), encoding="utf-8")
    (dashboard_data / "sample-patients.json").write_text(json.dumps(sample, indent=2), encoding="utf-8")
    print(json.dumps(summary, indent=2))


if __name__ == "__main__":
    main()
