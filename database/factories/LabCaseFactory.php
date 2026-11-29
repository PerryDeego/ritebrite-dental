<?php

namespace Database\Factories;

use App\Models\Appointment;
use App\Models\Patient;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<LabCase>
 */
class LabCaseFactory extends Factory
{
    public function definition(): array
    {
        return [
            'case_number' => 'LAB-'.fake()->unique()->numerify('#####'),
            'patient_reg_number' => Patient::factory(),
            'appointment_id' => Appointment::factory(),
            'lab_name' => fake()->company(),
            'case_type' => fake()->randomElement(['Crown', 'Bridge', 'Denture', 'Aligner']),
            'status' => fake()->randomElement(['pending', 'in_lab', 'ready', 'completed']),
            'due_date' => now()->addDays(fake()->numberBetween(3, 21)),
            'notes' => fake()->optional()->sentence(),
        ];
    }
}
