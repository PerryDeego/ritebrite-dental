<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class TreatmentPlan extends Model
{
    use HasFactory;

    protected $fillable = [
        'plan_number',
        'patient_reg_number',
        'title',
        'description',
        'status',
        'total_amount',
        'created_by',
        'sent_at',
        'decided_at',
        'decision_notes',
    ];

    protected $casts = [
        'total_amount' => 'decimal:2',
        'sent_at' => 'datetime',
        'decided_at' => 'datetime',
    ];

    public function patient(): BelongsTo
    {
        return $this->belongsTo(Patient::class, 'patient_reg_number', 'reg_number');
    }

    public function items(): HasMany
    {
        return $this->hasMany(TreatmentPlanItem::class);
    }

    public function recalculateTotal(): float
    {
        $total = (float) $this->items()->selectRaw('COALESCE(SUM(quantity * unit_cost), 0) as total')->value('total');

        $this->update(['total_amount' => $total]);

        return $total;
    }
}
