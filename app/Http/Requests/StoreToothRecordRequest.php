<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class StoreToothRecordRequest extends FormRequest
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
        return [
            'tooth_number' => ['required', 'integer', 'min:1', 'max:32'],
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
            'patient_reg_number' => [
                'required',
                'string',
                'exists:patients,reg_number',
                Rule::unique('tooth_records')->where(function ($query) {
                    $query->where('patient_reg_number', $this->input('patient_reg_number'))
                        ->where('tooth_number', $this->input('tooth_number'));
                }),
            ],
        ];
    }
}
