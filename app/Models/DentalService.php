<?php

namespace App\Models;

use App\Enums\Specialisation;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class DentalService extends Model
{
    use HasFactory;

    protected $primaryKey = 'service_code';

    public $incrementing = false;

    protected $keyType = 'string';

    protected $appends = ['effective_jmd_cost'];

    protected $fillable = [
        'service_code',
        'service_name',
        'specialist_type',
        'base_cost',
        'currency',
        'is_active',
    ];

    protected $casts = [
        'specialist_type' => Specialisation::class,
        'base_cost' => 'decimal:2',
        'is_active' => 'boolean',
    ];

    public function getEffectiveJmdCostAttribute(): float
    {
        if ($this->currency === 'USD') {
            $rate = HrSystemConfig::value('usd_to_jmd_rate') ?? 156.25;

            return round((float) $this->base_cost * (float) $rate, 2);
        }

        return (float) $this->base_cost;
    }
}
