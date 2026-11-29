<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class ToothRecord extends Model
{
    use HasFactory;

    protected $fillable = [
        'patient_reg_number',
        'tooth_number',
        'status',
        'surface',
        'notes',
        'updated_by_emp',
    ];

    protected function casts(): array
    {
        return [
            'tooth_number' => 'integer',
        ];
    }

    public function patient(): BelongsTo
    {
        return $this->belongsTo(Patient::class, 'patient_reg_number', 'reg_number');
    }

    public function doctor(): BelongsTo
    {
        return $this->belongsTo(StaffMember::class, 'updated_by_emp', 'emp_number');
    }
}
