<?php

namespace Database\Seeders;

use App\Enums\Specialisation;
use App\Enums\UserRole;
use App\Models\DentalService;
use App\Models\HrSystemConfig;
use App\Models\StaffMember;
use App\Models\User;
use Illuminate\Database\Seeder;

class RiteBriteSeeder extends Seeder
{
    public function run(): void
    {
        HrSystemConfig::updateOrCreate(['id' => 1], [
            'insurance_pct' => 80.00,
            'patient_copay_pct' => 20.00,
            'card_max_limit' => 15000.00,
            'usd_to_jmd_rate' => 156.25,
            'reminder_lead_hrs' => 48,
            'recall_inactive_days' => 180,
        ]);

        $services = [
            ['SRV-01', 'Dental Examination', Specialisation::Dentist, 4500.00, 'JMD'],
            ['SRV-02', 'Cleaning', Specialisation::Dentist, 6000.00, 'JMD'],
            ['SRV-03', 'Extraction', Specialisation::Dentist, 7500.00, 'JMD'],
            ['SRV-04', 'Fillings', Specialisation::Dentist, 10000.00, 'JMD'],
            ['SRV-05', 'X-Ray', Specialisation::Dentist, 3000.00, 'JMD'],
            ['SRV-06', 'Fluoride Treatment', Specialisation::Dentist, 3500.00, 'JMD'],
            ['SRV-07', 'Teeth Whitening', Specialisation::Dentist, 18000.00, 'JMD'],
            ['SRV-08', 'Root Canal', Specialisation::DentalSurgeon, 35000.00, 'JMD'],
            ['SRV-09', 'Crowning', Specialisation::DentalSurgeon, 40000.00, 'JMD'],
            ['SRV-10', 'Dentures', Specialisation::DentalSurgeon, 45000.00, 'JMD'],
            ['SRV-11', 'Dental Implants', Specialisation::DentalSurgeon, 120000.00, 'JMD'],
            ['SRV-12', 'Wisdom Tooth Surgery', Specialisation::DentalSurgeon, 25000.00, 'JMD'],
            ['SRV-13', 'Braces (Full Set)', Specialisation::Orthodontist, 8000.00, 'USD'],
            ['SRV-14', 'Braces Adjustment / Follow-Up', Specialisation::Orthodontist, 8500.00, 'JMD'],
            ['SRV-15', 'Retainers', Specialisation::Orthodontist, 15000.00, 'JMD'],
        ];

        foreach ($services as [$code, $name, $spec, $cost, $curr]) {
            DentalService::updateOrCreate(['service_code' => $code], [
                'service_name' => $name,
                'specialist_type' => $spec,
                'base_cost' => $cost,
                'currency' => $curr,
            ]);
        }

        $staffAccounts = [
            ['admin', 'Admin@RiteBrite2026', UserRole::AdminHr, 'Marcia', 'Campbell', '876-555-0101', Specialisation::Administration],
            ['reception', 'Desk@RiteBrite2026', UserRole::FrontDesk, 'Devon', 'Brown', '876-555-0102', Specialisation::Administration],
            ['dr.williams', 'Doc@RiteBrite2026', UserRole::Dentist, 'Dr. Andre', 'Williams', '876-555-0103', Specialisation::Dentist],
            ['dr.reid', 'Doc@RiteBrite2026', UserRole::DentalSurgeon, 'Dr. Simone', 'Reid', '876-555-0104', Specialisation::DentalSurgeon],
            ['dr.clarke', 'Doc@RiteBrite2026', UserRole::Orthodontist, 'Dr. Keisha', 'Clarke', '876-555-0105', Specialisation::Orthodontist],
        ];

        foreach ($staffAccounts as [$username, $pwd, $role, $first, $last, $phone, $spec]) {
            $user = User::updateOrCreate(['username' => $username], [
                'name' => "{$first} {$last}",
                'email' => "{$username}@ritebritedental.com",
                'password' => $pwd,
                'role' => $role,
            ]);

            StaffMember::updateOrCreate(['user_id' => $user->id], [
                'first_name' => $first,
                'last_name' => $last,
                'contact_number' => $phone,
                'specialisation' => $spec,
            ]);
        }

        $this->call(AssistantKnowledgeSeeder::class);
    }
}
