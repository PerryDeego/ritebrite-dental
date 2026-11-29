<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class ClinicalNote extends Model
{
    use HasFactory;

    protected $fillable = [
        'patient_reg_number',
        'staff_emp_number',
        'service_code',
        'subjective',
        'objective',
        'assessment',
        'plan',
    ];

    public function patient(): BelongsTo
    {
        return $this->belongsTo(Patient::class, 'patient_reg_number', 'reg_number');
    }

    public function doctor(): BelongsTo
    {
        return $this->belongsTo(StaffMember::class, 'staff_emp_number', 'emp_number');
    }

    public function service(): BelongsTo
    {
        return $this->belongsTo(DentalService::class, 'service_code', 'service_code');
    }
}
