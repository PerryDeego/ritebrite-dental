<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Conversation extends Model
{
    use HasFactory;

    protected $attributes = [
        'priority' => 'normal',
    ];

    protected $fillable = [
        'source',
        'visitor_name',
        'visitor_email',
        'visitor_phone',
        'patient_reg_number',
        'assigned_to',
        'status',
        'priority',
        'tags',
        'sla_due_at',
        'metadata',
        'last_message_at',
    ];

    protected $casts = [
        'metadata' => 'array',
        'tags' => 'array',
        'sla_due_at' => 'datetime',
        'last_message_at' => 'datetime',
    ];

    public function messages(): HasMany
    {
        return $this->hasMany(ConversationMessage::class);
    }

    public function leads(): HasMany
    {
        return $this->hasMany(Lead::class);
    }

    public function queries(): HasMany
    {
        return $this->hasMany(AssistantQuery::class);
    }

    public function patient(): BelongsTo
    {
        return $this->belongsTo(Patient::class, 'patient_reg_number', 'reg_number');
    }
}
