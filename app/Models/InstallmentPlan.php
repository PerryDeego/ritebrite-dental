<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Collection;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class InstallmentPlan extends Model
{
    use HasFactory;

    protected $fillable = [
        'plan_number',
        'patient_reg_number',
        'title',
        'total_amount',
        'down_payment',
        'frequency',
        'start_date',
        'status',
        'notes',
        'created_by',
    ];

    protected $casts = [
        'start_date' => 'date',
        'total_amount' => 'decimal:2',
        'down_payment' => 'decimal:2',
    ];

    protected $appends = ['balance_remaining', 'paid_amount'];

    public function patient(): BelongsTo
    {
        return $this->belongsTo(Patient::class, 'patient_reg_number', 'reg_number');
    }

    public function items(): HasMany
    {
        return $this->hasMany(InstallmentPlanItem::class);
    }

    public function getBalanceRemainingAttribute(): float
    {
        return (float) $this->installmentItems()
            ->whereIn('status', ['pending', 'overdue'])
            ->sum('amount');
    }

    public function getPaidAmountAttribute(): float
    {
        return (float) $this->installmentItems()->where('status', 'paid')->sum('amount');
    }

    private function installmentItems(): Collection
    {
        if (! $this->relationLoaded('items')) {
            $this->load('items');
        }

        /** @var Collection $items */
        $items = $this->getRelation('items');

        return $items;
    }
}
