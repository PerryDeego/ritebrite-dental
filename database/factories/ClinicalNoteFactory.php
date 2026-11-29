<?php

namespace Database\Factories;

use App\Models\ClinicalNote;
use App\Models\DentalService;
use App\Models\Patient;
use App\Models\StaffMember;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<ClinicalNote>
 */
class ClinicalNoteFactory extends Factory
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
            'staff_emp_number' => $this->staffEmpNumber(),
            'service_code' => DentalService::query()->inRandomOrder()->value('service_code'),
            'subjective' => $this->faker->sentence(10),
            'objective' => $this->faker->sentence(12),
            'assessment' => $this->faker->sentence(8),
            'plan' => $this->faker->sentence(12),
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

    private function staffEmpNumber(): string
    {
        $existing = StaffMember::query()->inRandomOrder()->value('emp_number');

        if ($existing) {
            return $existing;
        }

        return StaffMember::create([
            'first_name' => $this->faker->firstName(),
            'last_name' => $this->faker->lastName(),
            'contact_number' => $this->faker->phoneNumber(),
            'specialisation' => 'Dentist',
        ])->emp_number;
    }
}
