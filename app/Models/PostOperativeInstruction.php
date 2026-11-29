<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class PostOperativeInstruction extends Model
{
    use HasFactory;

    protected $table = 'post_op_instructions';

    protected $fillable = [
        'patient_reg_number',
        'appointment_id',
        'title',
        'body',
        'issued_by',
        'sent_at',
        'acknowledged_at',
    ];

    protected $casts = [
        'sent_at' => 'datetime',
        'acknowledged_at' => 'datetime',
    ];

    public function patient(): BelongsTo
    {
        return $this->belongsTo(Patient::class, 'patient_reg_number', 'reg_number');
    }

    public function appointment(): BelongsTo
    {
        return $this->belongsTo(Appointment::class);
    }
}
