<?php

namespace Database\Factories;

use App\Models\Patient;
use App\Models\PatientDocument;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<PatientDocument>
 */
class PatientDocumentFactory extends Factory
{
    public function definition(): array
    {
        return [
            'patient_reg_number' => Patient::factory(),
            'title' => fake()->sentence(3),
            'description' => fake()->sentence(),
            'file_path' => 'patient-documents/'.fake()->uuid().'.pdf',
            'original_name' => fake()->word().'.pdf',
            'mime_type' => 'application/pdf',
            'size_bytes' => fake()->numberBetween(1024, 512000),
            'uploaded_by' => 'admin',
        ];
    }
}
