<?php

namespace Database\Factories;

use App\Models\Patient;
use App\Models\PatientIntakeForm;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<PatientIntakeForm>
 */
class PatientIntakeFormFactory extends Factory
{
    public function definition(): array
    {
        return [
            'patient_reg_number' => Patient::factory(),
            'appointment_id' => null,
            'medical_conditions' => fake()->sentence(),
            'current_medications' => fake()->sentence(),
            'allergies' => fake()->word(),
            'smoking_status' => 'never',
            'pregnancy_status' => 'not_applicable',
            'additional_notes' => fake()->sentence(),
            'signed_name' => fake()->name(),
            'signed_at' => now(),
            'ip_address' => '127.0.0.1',
            'user_agent' => 'RiteBrite Test Suite',
        ];
    }

    public function pending(): static
    {
        return $this->state(fn (array $attributes): array => [
            'signed_name' => null,
            'signed_at' => null,
            'ip_address' => null,
            'user_agent' => null,
        ]);
    }
}
