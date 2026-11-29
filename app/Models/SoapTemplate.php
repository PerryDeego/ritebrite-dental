<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class SoapTemplate extends Model
{
    use HasFactory;

    protected $fillable = [
        'name',
        'specialisation',
        'subjective',
        'objective',
        'assessment',
        'plan',
        'created_by',
        'is_active',
    ];

    protected $casts = [
        'is_active' => 'boolean',
    ];
}
