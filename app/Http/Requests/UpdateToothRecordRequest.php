<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class UpdateToothRecordRequest extends FormRequest
{
    /**
     * Determine if the user is authorized to make this request.
     */
    public function authorize(): bool
    {
        return $this->user() !== null;
    }

    /**
     * Get the validation rules that apply to the request.
     *
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        $toothRecord = $this->route('tooth_record');

        return [
            'patient_reg_number' => ['sometimes', 'string', 'exists:patients,reg_number'],
            'tooth_number' => [
                'sometimes',
                'integer',
                'min:1',
                'max:32',
                Rule::unique('tooth_records')->where(function ($query) {
                    $query->where('patient_reg_number', $this->input(
                        'patient_reg_number',
                        $this->route('tooth_record')?->patient_reg_number
                    ));
                })->ignore($toothRecord),
            ],
            'status' => ['sometimes', 'required', Rule::in([
                'healthy',
                'caries',
                'filled',
                'root_canal',
                'crown',
                'implant',
                'braces_bracket',
                'extracted',
            ])],
            'surface' => ['nullable', 'string', 'max:20'],
            'notes' => ['nullable', 'string', 'max:255'],
            'updated_by_emp' => ['nullable', 'string', 'exists:staff_members,emp_number'],
        ];
    }
}
