import React, { useEffect } from 'react';
import { Check, Coins, Gem, Heart, RefreshCw, Sparkles, Store, X } from 'lucide-react';
import { ShrineOffer } from '../game/types';

interface ShrineShopModalProps {
  gold: number;
  offers: ShrineOffer[];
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
        className="glass-panel"
        style={{
          width: '94vw',
          maxWidth: '760px',
          borderRadius: '20px',
          padding: '24px 26px',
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
                WANDERING SHRINE
              </h2>
              <div style={{ fontSize: '12px', color: '#94a3b8' }}>
                Spend Run Gold for relics, blessings, or restoration (prices rise per purchase)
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
              {gold} GOLD
            </span>
          </div>
        </div>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))',
            gap: '12px',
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
                  <span style={{ color: '#64748b' }}>[{idx + 1}]</span>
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
                      {offer.price} GOLD {!affordable && '· LOW GOLD'}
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
            style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', padding: '10px 22px' }}
          >
            <X size={15} />
            Leave Shrine & Resume [Esc / Space]
          </button>
        </div>
      </div>
    </div>
  );
};
