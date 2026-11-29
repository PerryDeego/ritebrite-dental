<?php

namespace Database\Seeders;

use App\Models\Appointment;
use App\Models\Patient;
use App\Models\StaffMember;
use App\Models\Transaction;
use Illuminate\Database\Seeder;

class ClinicalSeeder extends Seeder
{
    private const PORTAL_PASSWORD = 'Patient@RiteBrite2026';

    public function run(): void
    {
        $dentist = StaffMember::where('specialisation', 'Dentist')->first();
        $surgeon = StaffMember::where('specialisation', 'Dental Surgeon')->first();
        $ortho = StaffMember::where('specialisation', 'Orthodontist')->first();

        // 1. Create 5 Realistic Patients
        $p1 = Patient::create([
            'first_name' => 'Shanice',
            'last_name' => 'Thompson',
            'email' => 'shanice.thompson@example.com',
            'password' => self::PORTAL_PASSWORD,
            'phone_number' => '876-555-0211',
            'date_of_birth' => '1994-05-14',
            'gender' => 'Female',
            'address' => '14 Hope Road',
            'city' => 'Kingston',
            'state' => 'St. Andrew',
            'zip_code' => 'JMAAW06',
            'allergies' => 'Penicillin',
        ]);

        $p2 = Patient::create([
            'first_name' => 'Damion',
            'last_name' => 'Morrison',
            'email' => 'damion.morrison@example.com',
            'password' => self::PORTAL_PASSWORD,
            'phone_number' => '876-555-0212',
            'date_of_birth' => '1988-11-02',
            'gender' => 'Male',
            'address' => '22 Braeton Parkway',
            'city' => 'Portmore',
            'state' => 'St. Catherine',
            'zip_code' => 'JMACE04',
            'allergies' => null,
        ]);

        $p3 = Patient::create([
            'first_name' => 'Brianna',
            'last_name' => 'Campbell',
            'email' => 'brianna.c@example.com',
            'password' => self::PORTAL_PASSWORD,
            'phone_number' => '876-555-0213',
            'date_of_birth' => '2003-08-21',
            'gender' => 'Female',
            'address' => '8 Manchester Road',
            'city' => 'Mandeville',
            'state' => 'Manchester',
            'zip_code' => 'JMAAN02',
            'allergies' => 'Latex',
        ]);

        // Inactive > 6 months patient (triggers 6-Month Recall Report)
        $p4 = Patient::create([
            'first_name' => 'Trevor',
            'last_name' => 'Bennett',
            'email' => 't.bennett@example.com',
            'password' => self::PORTAL_PASSWORD,
            'phone_number' => '876-555-0214',
            'date_of_birth' => '1979-03-19',
            'gender' => 'Male',
            'address' => '45 Constant Spring Road',
            'city' => 'Kingston',
            'state' => 'St. Andrew',
            'zip_code' => 'JMAAW08',
            'last_treatment' => 'Dental Examination',
            'last_appt_date' => now()->subDays(210)->toDateString(),
        ]);

        // 2. Process 80/20 Health Card Checkouts (Generates Receipts & Updates Balances)
        if ($dentist) {
            Transaction::processCheckout([
                'patient_reg_number' => $p1->reg_number,
                'staff_emp_number' => $dentist->emp_number,
                'service_code' => 'SRV-02', // Cleaning ($6,000 -> Card pays $4,800, Patient pays $1,200)
                'use_health_card' => true,
                'patient_paid' => 1200.00,
                'payment_method' => 'card',
            ]);
        }

        if ($surgeon) {
            Transaction::processCheckout([
                'patient_reg_number' => $p2->reg_number,
                'staff_emp_number' => $surgeon->emp_number,
                'service_code' => 'SRV-08', // Root Canal ($35,000 -> Hits $15,000 card cap, Patient owes $20,000, pays $15,000 -> $5,000 balance)
                'use_health_card' => true,
                'patient_paid' => 15000.00,
                'payment_method' => 'cash',
            ]);
        }

        // 3. Book Upcoming Appointments (Including one within 48 hrs for Reminder Queue testing)
        if ($ortho) {
            Appointment::bookSlot([
                'patient_reg_number' => $p3->reg_number,
                'staff_emp_number' => $ortho->emp_number,
                'service_code' => 'SRV-14', // Braces Adjustment
                'scheduled_at' => now()->addHours(24)->setMinute(0)->setSecond(0)->toDateTimeString(),
                'notes' => 'Monthly wire tightening and band replacement',
            ]);
        }

        if ($dentist) {
            Appointment::bookSlot([
                'patient_reg_number' => $p1->reg_number,
                'staff_emp_number' => $dentist->emp_number,
                'service_code' => 'SRV-04', // Fillings
                'scheduled_at' => now()->addDays(5)->setHour(10)->setMinute(30)->setSecond(0)->toDateTimeString(),
                'notes' => 'Upper right molar composite filling',
            ]);
        }
    }
}
