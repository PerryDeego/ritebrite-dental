<?php

namespace Database\Factories;

use App\Enums\Specialisation;
use App\Models\StaffMember;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<StaffMember>
 */
class StaffMemberFactory extends Factory
{
    public function definition(): array
    {
        return [
            'first_name' => fake()->firstName(),
            'last_name' => fake()->lastName(),
            'contact_number' => '876-555-'.fake()->unique()->numberBetween(1000, 9999),
            'specialisation' => Specialisation::Dentist,
            'is_active' => true,
        ];
    }
}
