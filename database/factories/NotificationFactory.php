<?php

namespace Database\Factories;

use App\Models\Notification;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<Notification>
 */
class NotificationFactory extends Factory
{
    /**
     * Define the model's default state.
     *
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
            'patient_reg_number' => 'PT-'.fake()->unique()->numberBetween(10000, 99999),
            'patient_name' => fake()->name(),
            'contact_number' => fake()->phoneNumber(),
            'channel' => fake()->randomElement(['sms', 'email', 'whatsapp']),
            'message' => fake()->sentence(),
            'status' => 'sent',
            'sent_at' => now(),
        ];
    }
}
