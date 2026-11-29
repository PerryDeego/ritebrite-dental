<?php

namespace Database\Factories;

use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<SoapTemplate>
 */
class SoapTemplateFactory extends Factory
{
    public function definition(): array
    {
        return [
            'name' => fake()->unique()->words(3, true),
            'specialisation' => fake()->optional()->randomElement(['Dentist', 'Dental Surgeon', 'Orthodontist']),
            'subjective' => fake()->sentence(),
            'objective' => fake()->sentence(),
            'assessment' => fake()->sentence(),
            'plan' => fake()->sentence(),
            'created_by' => null,
            'is_active' => true,
        ];
    }
}
