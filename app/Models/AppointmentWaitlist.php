<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class AppointmentWaitlist extends Model
{
    use HasFactory;

    protected $table = 'appointment_waitlist';

    protected $fillable = [
        'patient_reg_number',
        'service_code',
        'preferred_staff_emp_number',
        'requested_for',
        'status',
        'priority',
        'notes',
        'created_by',
        'fulfilled_appointment_id',
    ];

    protected $casts = [
        'requested_for' => 'datetime',
    ];

    public function patient(): BelongsTo
    {
        return $this->belongsTo(Patient::class, 'patient_reg_number', 'reg_number');
    }

    public function service(): BelongsTo
    {
        return $this->belongsTo(DentalService::class, 'service_code', 'service_code');
    }

    public function doctor(): BelongsTo
    {
        return $this->belongsTo(StaffMember::class, 'preferred_staff_emp_number', 'emp_number');
    }

    public function fulfilledAppointment(): BelongsTo
    {
        return $this->belongsTo(Appointment::class, 'fulfilled_appointment_id');
    }
}
