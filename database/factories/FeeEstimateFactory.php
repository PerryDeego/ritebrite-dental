<?php

namespace Database\Factories;

use App\Models\Patient;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<FeeEstimate>
 */
class FeeEstimateFactory extends Factory
{
    public function definition(): array
    {
        return [
            'patient_reg_number' => Patient::factory(),
            'title' => fake()->sentence(3),
            'payload' => ['items' => []],
            'subtotal' => fake()->randomFloat(2, 100, 5000),
            'insurance_estimate' => fake()->randomFloat(2, 0, 2000),
            'patient_responsibility' => fake()->randomFloat(2, 0, 3000),
            'created_by' => null,
        ];
    }
}
