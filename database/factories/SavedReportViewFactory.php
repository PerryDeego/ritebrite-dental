<?php

namespace Database\Factories;

use App\Models\User;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<SavedReportView>
 */
class SavedReportViewFactory extends Factory
{
    public function definition(): array
    {
        return [
            'user_id' => User::factory(),
            'name' => fake()->unique()->words(2, true),
            'report_type' => fake()->randomElement(['appointments', 'income', 'treatments']),
            'filters' => ['date_from' => now()->subDays(30)->toDateString()],
        ];
    }
}
