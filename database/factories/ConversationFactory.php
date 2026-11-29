<?php

namespace Database\Factories;

use App\Models\Conversation;
use App\Models\Patient;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<Conversation>
 */
class ConversationFactory extends Factory
{
    public function definition(): array
    {
        return [
            'source' => 'website',
            'visitor_name' => fake()->name(),
            'visitor_email' => fake()->unique()->safeEmail(),
            'visitor_phone' => '876-555-'.fake()->unique()->numberBetween(1000, 9999),
            'status' => 'open',
            'last_message_at' => now(),
        ];
    }

    public function messenger(): static
    {
        return $this->state(fn (array $attributes): array => [
            'source' => 'messenger',
            'metadata' => ['page_id' => config('services.messenger.page_id')],
        ]);
    }

    public function patientPortal(): static
    {
        return $this->state(fn (array $attributes): array => [
            'source' => 'patient',
            'visitor_name' => null,
            'visitor_email' => null,
            'visitor_phone' => null,
            'patient_reg_number' => Patient::factory(),
        ]);
    }
}
