<?php

namespace Database\Factories;

use App\Enums\Specialisation;
use App\Models\DentalService;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<DentalService>
 */
class DentalServiceFactory extends Factory
{
    public function definition(): array
    {
        return [
            'service_code' => 'SRV-'.fake()->unique()->numerify('#####'),
            'service_name' => fake()->randomElement(['Dental Examination', 'Cleaning', 'Fillings']),
            'specialist_type' => Specialisation::Dentist,
            'base_cost' => fake()->numberBetween(3000, 15000),
            'currency' => 'JMD',
            'is_active' => true,
        ];
    }
}
