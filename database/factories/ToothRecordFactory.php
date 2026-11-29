<?php

namespace Database\Factories;

use App\Models\Patient;
use App\Models\StaffMember;
use App\Models\ToothRecord;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<ToothRecord>
 */
class ToothRecordFactory extends Factory
{
    /**
     * Define the model's default state.
     *
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
            'patient_reg_number' => $this->patientRegNumber(),
            'tooth_number' => $this->faker->numberBetween(1, 32),
            'status' => $this->faker->randomElement([
                'healthy',
                'caries',
                'filled',
                'root_canal',
                'crown',
                'implant',
                'braces_bracket',
                'extracted',
            ]),
            'surface' => $this->faker->optional()->randomElement(['MO', 'MOD', 'O', 'DI', 'Buccal']),
            'notes' => $this->faker->optional()->sentence(8),
            'updated_by_emp' => StaffMember::query()->inRandomOrder()->value('emp_number'),
        ];
    }

    private function patientRegNumber(): string
    {
        $existing = Patient::query()->inRandomOrder()->value('reg_number');

        if ($existing) {
            return $existing;
        }

        return Patient::create([
            'first_name' => $this->faker->firstName(),
            'last_name' => $this->faker->lastName(),
            'phone_number' => $this->faker->phoneNumber(),
            'date_of_birth' => $this->faker->date(),
            'address' => $this->faker->address(),
        ])->reg_number;
    }
}
