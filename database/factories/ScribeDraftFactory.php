<?php

namespace Database\Factories;

use App\Models\Appointment;
use App\Models\ScribeDraft;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<ScribeDraft>
 */
class ScribeDraftFactory extends Factory
{
    public function definition(): array
    {
        return [
            'appointment_id' => Appointment::factory(),
            'raw_text' => fake()->paragraph(),
            'subjective' => fake()->sentence(),
            'objective' => fake()->sentence(),
            'assessment' => fake()->sentence(),
            'plan' => fake()->sentence(),
            'status' => 'draft',
        ];
    }
}
