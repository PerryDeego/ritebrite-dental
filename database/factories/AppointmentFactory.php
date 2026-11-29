<?php

namespace Database\Factories;

use App\Enums\AppointmentStatus;
use App\Models\Appointment;
use App\Models\DentalService;
use App\Models\Patient;
use App\Models\StaffMember;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<Appointment>
 */
class AppointmentFactory extends Factory
{
    public function definition(): array
    {
        return [
            'patient_reg_number' => Patient::factory(),
            'staff_emp_number' => StaffMember::factory(),
            'service_code' => DentalService::factory(),
            'scheduled_at' => now()->addDays(2),
            'status' => AppointmentStatus::Scheduled,
            'notes' => fake()->optional()->sentence(),
        ];
    }
}
