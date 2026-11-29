<?php

namespace Database\Factories;

use App\Models\Patient;
use App\Models\SignedDocument;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<SignedDocument>
 */
class SignedDocumentFactory extends Factory
{
    public function definition(): array
    {
        return [
            'patient_reg_number' => Patient::factory(),
            'appointment_id' => null,
            'type' => fake()->randomElement(['consent', 'treatment_plan']),
            'title' => fake()->sentence(3),
            'content' => fake()->paragraph(),
            'status' => 'pending',
            'created_by' => 'admin',
        ];
    }

    public function signed(): static
    {
        return $this->state(fn (array $attributes): array => [
            'status' => 'signed',
            'signed_name' => fake()->name(),
            'signed_at' => now(),
            'ip_address' => '127.0.0.1',
            'user_agent' => 'RiteBrite Test Suite',
        ]);
    }
}
