<?php

namespace Database\Factories;

use App\Models\Appointment;
use App\Models\Patient;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<PostOperativeInstruction>
 */
class PostOperativeInstructionFactory extends Factory
{
    public function definition(): array
    {
        return [
            'patient_reg_number' => Patient::factory(),
            'appointment_id' => Appointment::factory(),
            'title' => fake()->sentence(4),
            'body' => fake()->paragraph(),
            'issued_by' => null,
            'sent_at' => now(),
            'acknowledged_at' => null,
        ];
    }

    public function acknowledged(): static
    {
        return $this->state(fn (array $attributes): array => [
            'acknowledged_at' => now(),
        ]);
    }
}
