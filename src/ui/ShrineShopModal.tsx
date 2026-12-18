import React, { useEffect } from 'react';
import { Check, Coins, Gem, Heart, RefreshCw, Sparkles, Store, X } from 'lucide-react';
import { ShrineOffer } from '../game/types';

interface ShrineShopModalProps {
  gold: number;
  offers: ShrineOffer[];
  isPortrait?: boolean;
  isTouchMode?: boolean;
  onBuy: (uid: string) => void;
  onLeave: () => void;
}

function getOfferIcon(kind: ShrineOffer['kind'], color: string) {
  switch (kind) {
    case 'relic':
      return <Gem size={18} color={color} />;
    case 'upgrade':
      return <Sparkles size={18} color={color} />;
    case 'reroll_banish':
      return <RefreshCw size={18} color={color} />;
    case 'full_heal':
      return <Heart size={18} color={color} />;
  }
}

export const ShrineShopModal: React.FC<ShrineShopModalProps> = ({
  gold,
  offers,
  isPortrait = false,
  isTouchMode = false,
  onBuy,
  onLeave,
}) => {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Escape' || e.code === 'Space') {
        e.preventDefault();
        e.stopPropagation();
        onLeave();
        return;
      }
      if (e.code === 'Digit1' || e.code === 'Digit2' || e.code === 'Digit3' || e.code === 'Digit4') {
        const idx = Number(e.code.replace('Digit', '')) - 1;
        const offer = offers[idx];
        if (offer && !offer.purchased && gold >= offer.price) {
          e.preventDefault();
          e.stopPropagation();
          onBuy(offer.uid);
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [gold, offers, onBuy, onLeave]);

  return (
    <div className="modal-backdrop">
      <div
        className="glass-panel modal-card-pop"
        style={{
          width: isPortrait ? '100%' : '94vw',
          maxWidth: isPortrait ? '460px' : '760px',
          borderRadius: isPortrait ? '16px' : '20px',
          padding: isPortrait ? '16px 14px' : '24px 26px',
          borderColor: 'rgba(251, 191, 36, 0.65)',
          boxShadow: '0 0 38px rgba(251, 191, 36, 0.25)',
        }}
      >
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            marginBottom: '16px',
            flexWrap: 'wrap',
            gap: '10px',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <Store size={22} color="#fbbf24" />
            <div>
              <h2 className="font-display" style={{ fontSize: '22px', fontWeight: 800, color: '#f8fafc' }}>
                ITEM SHOP
              </h2>
              <div style={{ fontSize: '12px', color: '#94a3b8' }}>
                Spend Coins for bonus items, upgrades, or a full heal
              </div>
            </div>
          </div>

          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '7px',
              padding: '7px 14px',
              borderRadius: '999px',
              background: 'rgba(250, 204, 21, 0.16)',
              border: '1px solid rgba(250, 204, 21, 0.5)',
            }}
          >
            <Coins size={16} color="#facc15" />
            <span className="font-mono-num" style={{ fontWeight: 900, color: '#fde047', fontSize: '15px' }}>
              {gold} COINS
            </span>
          </div>
        </div>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: isPortrait ? '1fr' : 'repeat(auto-fit, minmax(260px, 1fr))',
            gap: isPortrait ? '9px' : '12px',
            marginBottom: '18px',
          }}
        >
          {offers.map((offer, idx) => {
            const affordable = !offer.purchased && gold >= offer.price;
            return (
              <button
                key={offer.uid}
                type="button"
                disabled={!affordable}
                onClick={() => onBuy(offer.uid)}
                style={{
                  textAlign: 'left',
                  padding: '14px',
                  borderRadius: '12px',
                  background: offer.purchased
                    ? 'rgba(15, 23, 42, 0.5)'
                    : 'rgba(15, 23, 42, 0.88)',
                  border: `1px solid ${
                    offer.purchased
                      ? 'rgba(52, 211, 153, 0.4)'
                      : affordable
                        ? `${offer.color}77`
                        : 'rgba(148, 163, 184, 0.2)'
                  }`,
                  opacity: offer.purchased ? 0.65 : affordable ? 1 : 0.58,
                  cursor: affordable ? 'pointer' : 'not-allowed',
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'space-between',
                  gap: '10px',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'flex-start', gap: '10px' }}>
                  <div
                    style={{
                      width: '34px',
                      height: '34px',
                      borderRadius: '9px',
                      background: `${offer.color}20`,
                      border: `1px solid ${offer.color}55`,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0,
                    }}
                  >
                    {getOfferIcon(offer.kind, offer.color)}
                  </div>
                  <div>
                    <div style={{ fontWeight: 800, color: '#f8fafc', fontSize: '0.94rem' }}>
                      {offer.title}
                    </div>
                    <div style={{ fontSize: '0.78rem', color: '#cbd5e1', marginTop: '3px', lineHeight: 1.35 }}>
                      {offer.description}
                    </div>
                  </div>
                </div>

                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    borderTop: '1px solid rgba(148, 163, 184, 0.14)',
                    paddingTop: '8px',
                    fontSize: '0.78rem',
                    fontWeight: 800,
                  }}
                >
                  <span style={{ color: '#64748b' }}>
                    {isTouchMode ? (affordable ? 'Tap to Buy' : '') : `[${idx + 1}]`}
                  </span>
                  {offer.purchased ? (
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', color: '#34d399' }}>
                      <Check size={14} /> PURCHASED
                    </span>
                  ) : (
                    <span
                      className="font-mono-num"
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '5px',
                        color: affordable ? '#fde047' : '#f87171',
                      }}
                    >
                      <Coins size={13} />
                      {offer.price} COINS {!affordable && '· NEED COINS'}
                    </span>
                  )}
                </div>
              </button>
            );
          })}
        </div>

        <div style={{ display: 'flex', justifyContent: 'center' }}>
          <button
            onClick={onLeave}
            className="btn-secondary"
            style={{
              width: isPortrait ? '100%' : undefined,
              justifyContent: 'center',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '8px',
              padding: '10px 22px',
            }}
          >
            <X size={15} />
            {isTouchMode ? 'Close Shop & Play' : 'Close Shop & Play [Esc / Space]'}
          </button>
        </div>
      </div>
    </div>
  );
};
