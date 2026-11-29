<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class SignedDocument extends Model
{
    use HasFactory;

    protected $fillable = [
        'patient_reg_number',
        'appointment_id',
        'type',
        'title',
        'content',
        'status',
        'signed_name',
        'signed_at',
        'ip_address',
        'user_agent',
        'created_by',
    ];

    protected $casts = [
        'signed_at' => 'datetime',
    ];

    protected $appends = ['is_signed'];

    public function patient(): BelongsTo
    {
        return $this->belongsTo(Patient::class, 'patient_reg_number', 'reg_number');
    }

    public function appointment(): BelongsTo
    {
        return $this->belongsTo(Appointment::class);
    }

    public function getIsSignedAttribute(): bool
    {
        return $this->status === 'signed';
    }
}
