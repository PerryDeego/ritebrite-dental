<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class FeeEstimate extends Model
{
    use HasFactory;

    protected $fillable = [
        'patient_reg_number',
        'title',
        'payload',
        'subtotal',
        'insurance_estimate',
        'patient_responsibility',
        'created_by',
    ];

    protected $casts = [
        'payload' => 'array',
        'subtotal' => 'decimal:2',
        'insurance_estimate' => 'decimal:2',
        'patient_responsibility' => 'decimal:2',
    ];

    public function patient(): BelongsTo
    {
        return $this->belongsTo(Patient::class, 'patient_reg_number', 'reg_number');
    }
}
