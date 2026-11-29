<?php

namespace Database\Factories;

use App\Models\AssistantQuery;
use App\Models\Conversation;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<AssistantQuery>
 */
class AssistantQueryFactory extends Factory
{
    public function definition(): array
    {
        return [
            'conversation_id' => Conversation::factory(),
            'requester_type' => 'visitor',
            'question' => fake()->sentence(),
            'answer' => fake()->paragraph(),
            'sources' => ['faq'],
        ];
    }

    public function patient(): static
    {
        return $this->state(fn (array $attributes): array => [
            'requester_type' => 'patient',
        ]);
    }
}
