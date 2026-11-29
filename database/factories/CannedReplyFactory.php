<?php

namespace Database\Factories;

use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<CannedReply>
 */
class CannedReplyFactory extends Factory
{
    public function definition(): array
    {
        return [
            'title' => fake()->unique()->sentence(3),
            'category' => fake()->optional()->randomElement(['billing', 'appointments', 'general']),
            'body' => fake()->paragraph(),
            'created_by' => null,
            'is_active' => true,
        ];
    }
}
