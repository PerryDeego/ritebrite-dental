<?php

namespace Database\Factories;

use App\Models\Patient;
use App\Models\TreatmentPlan;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<TreatmentPlan>
 */
class TreatmentPlanFactory extends Factory
{
    public function definition(): array
    {
        return [
            'plan_number' => 'TP-'.fake()->unique()->numerify('#####'),
            'patient_reg_number' => Patient::factory(),
            'title' => fake()->sentence(3),
            'description' => fake()->optional()->paragraph(),
            'status' => 'draft',
            'total_amount' => fake()->randomFloat(2, 100, 5000),
            'created_by' => null,
            'sent_at' => null,
            'decided_at' => null,
            'decision_notes' => null,
        ];
    }

    public function sent(): static
    {
        return $this->state(fn (array $attributes): array => [
            'status' => 'sent',
            'sent_at' => now(),
        ]);
    }

    public function approved(): static
    {
        return $this->state(fn (array $attributes): array => [
            'status' => 'approved',
            'sent_at' => now()->subDay(),
            'decided_at' => now(),
        ]);
    }
}
