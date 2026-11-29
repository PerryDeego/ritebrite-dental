<?php

namespace Database\Factories;

use App\Models\InstallmentPlan;
use App\Models\InstallmentPlanItem;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<InstallmentPlanItem>
 */
class InstallmentPlanItemFactory extends Factory
{
    public function definition(): array
    {
        return [
            'installment_plan_id' => InstallmentPlan::factory(),
            'due_date' => now()->addWeek(),
            'amount' => 5000,
            'status' => 'pending',
        ];
    }

    public function paid(): static
    {
        return $this->state(fn (array $attributes): array => [
            'status' => 'paid',
            'paid_at' => now(),
        ]);
    }
}
