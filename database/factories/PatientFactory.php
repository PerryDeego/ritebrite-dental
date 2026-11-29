<?php

namespace Database\Factories;

use App\Models\Patient;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<Patient>
 */
class PatientFactory extends Factory
{
    /**
     * Define the model's default state.
     *
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
            'first_name' => fake()->firstName(),
            'last_name' => fake()->lastName(),
            'email' => fake()->unique()->safeEmail(),
            'phone_number' => '876-555-'.fake()->unique()->numberBetween(1000, 9999),
            'date_of_birth' => fake()->dateTimeBetween('-45 years', '-18 years')->format('Y-m-d'),
            'gender' => fake()->randomElement(['Female', 'Male']),
            'address' => fake()->streetAddress(),
            'city' => 'Kingston',
            'state' => 'St. Andrew',
            'zip_code' => 'JMAAW06',
            'allergies' => fake()->optional()->randomElement(['Penicillin', 'Latex', null]),
            'password' => null,
        ];
    }

    /**
     * Give the patient portal credentials for authentication tests.
     */
    public function withPortalPassword(?string $password = null): static
    {
        return $this->state(fn (): array => [
            'password' => $password ?? 'Patient@RiteBrite2026',
        ]);
    }
}
