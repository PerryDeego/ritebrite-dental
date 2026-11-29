<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class ScribeDraft extends Model
{
    use HasFactory;

    protected $fillable = [
        'patient_reg_number',
        'staff_emp_number',
        'appointment_id',
        'raw_text',
        'subjective',
        'objective',
        'assessment',
        'plan',
        'status',
    ];

    public function patient(): BelongsTo
    {
        return $this->belongsTo(Patient::class, 'patient_reg_number', 'reg_number');
    }

    public function doctor(): BelongsTo
    {
        return $this->belongsTo(StaffMember::class, 'staff_emp_number', 'emp_number');
    }

    public function appointment(): BelongsTo
    {
        return $this->belongsTo(Appointment::class);
    }
}
