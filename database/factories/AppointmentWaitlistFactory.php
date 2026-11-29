<?php

namespace Database\Factories;

use App\Models\Appointment;
use App\Models\AppointmentWaitlist;
use App\Models\DentalService;
use App\Models\Patient;
use App\Models\StaffMember;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<AppointmentWaitlist>
 */
class AppointmentWaitlistFactory extends Factory
{
    public function definition(): array
    {
        return [
            'patient_reg_number' => Patient::factory(),
            'service_code' => DentalService::factory(),
            'preferred_staff_emp_number' => StaffMember::factory(),
            'requested_for' => now()->addDay(),
            'status' => 'pending',
            'priority' => 'normal',
            'notes' => fake()->optional()->sentence(),
            'created_by' => null,
            'fulfilled_appointment_id' => null,
        ];
    }

    public function fulfilled(): static
    {
        return $this->state(fn (array $attributes): array => [
            'status' => 'fulfilled',
            'fulfilled_appointment_id' => Appointment::factory(),
        ]);
    }
}
