<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class HrSystemConfig extends Model
{
    public $incrementing = false;

    protected $fillable = [
        'id',
        'insurance_pct',
        'patient_copay_pct',
        'card_max_limit',
        'usd_to_jmd_rate',
        'reminder_lead_hrs',
        'recall_inactive_days',
    ];
}
