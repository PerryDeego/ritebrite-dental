<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class PatientIntakeForm extends Model
{
    use HasFactory;

    protected $fillable = [
        'patient_reg_number',
        'appointment_id',
        'medical_conditions',
        'current_medications',
        'allergies',
        'smoking_status',
        'pregnancy_status',
        'additional_notes',
        'signed_name',
        'signed_at',
        'ip_address',
        'user_agent',
    ];

    protected $casts = [
        'signed_at' => 'datetime',
    ];

    protected $appends = ['is_complete'];

    public function patient(): BelongsTo
    {
        return $this->belongsTo(Patient::class, 'patient_reg_number', 'reg_number');
    }

    public function appointment(): BelongsTo
    {
        return $this->belongsTo(Appointment::class);
    }

    public function getIsCompleteAttribute(): bool
    {
        return ! empty($this->signed_name) && ! empty($this->signed_at);
    }
}
