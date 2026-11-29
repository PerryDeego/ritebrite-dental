<?php

namespace Database\Factories;

use App\Models\Appointment;
use App\Models\AppointmentResponseToken;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<AppointmentResponseToken>
 */
class AppointmentResponseTokenFactory extends Factory
{
    public function definition(): array
    {
        return [
            'appointment_id' => Appointment::factory(),
            'token_hash' => hash('sha256', fake()->unique()->sha256()),
            'expires_at' => now()->addDays(7),
        ];
    }
}
