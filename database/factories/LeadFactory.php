<?php

namespace Database\Factories;

use App\Models\Conversation;
use App\Models\Lead;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<Lead>
 */
class LeadFactory extends Factory
{
    public function definition(): array
    {
        return [
            'conversation_id' => Conversation::factory(),
            'name' => fake()->name(),
            'email' => fake()->unique()->safeEmail(),
            'phone' => '876-555-'.fake()->unique()->numberBetween(1000, 9999),
            'intent' => fake()->randomElement(['booking', 'pricing', 'general']),
            'status' => 'new',
        ];
    }
}
