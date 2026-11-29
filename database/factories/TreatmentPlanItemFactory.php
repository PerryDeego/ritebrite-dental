<?php

namespace Database\Factories;

use App\Models\DentalService;
use App\Models\TreatmentPlan;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<TreatmentPlanItem>
 */
class TreatmentPlanItemFactory extends Factory
{
    public function definition(): array
    {
        return [
            'treatment_plan_id' => TreatmentPlan::factory(),
            'service_code' => DentalService::factory(),
            'description' => fake()->sentence(3),
            'quantity' => 1,
            'unit_cost' => fake()->randomFloat(2, 50, 2000),
        ];
    }
}
