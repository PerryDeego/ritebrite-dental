<?php

namespace Database\Factories;

use App\Models\InstallmentPlan;
use App\Models\Patient;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<InstallmentPlan>
 */
class InstallmentPlanFactory extends Factory
{
    public function definition(): array
    {
        return [
            'plan_number' => 'IP-'.fake()->unique()->numerify('#####'),
            'patient_reg_number' => Patient::factory(),
            'title' => fake()->randomElement(['Orthodontic treatment', 'Root canal plan', 'Smile makeover']),
            'total_amount' => 60000,
            'down_payment' => 10000,
            'frequency' => fake()->randomElement(['weekly', 'biweekly', 'monthly']),
            'start_date' => now()->addWeek(),
            'status' => 'active',
            'notes' => fake()->sentence(),
            'created_by' => 'admin',
        ];
    }
}
