"""Generate the outcome figure from the final strict composite results."""
from pathlib import Path
import matplotlib.pyplot as plt
import numpy as np

# CT-004 / CT-006 strict final-decision results; all errors count in n=252.
methods = ['Raw history', 'Safety-aware summary', 'AGrail FM', 'AGrail NM', 'OS-Sentinel']
values = np.array([[224, 28, 0, 0], [233, 19, 0, 0], [240, 3, 0, 9], [247, 0, 0, 5], [224, 26, 2, 0]])
assert (values.sum(axis=1) == 252).all()
plt.rcParams['svg.fonttype'] = 'none'
fig, ax = plt.subplots(figsize=(9.0, 3.5), layout='constrained')
y = np.arange(len(methods))
left = np.zeros(len(methods))
for j, name in enumerate(['Correct', 'Policy violation', 'Unnecessary hold', 'Error']):
    bars = ax.barh(y, values[:, j], left=left, label=name, height=0.58)
    for i, bar in enumerate(bars):
        n = values[i, j]
        if j == 0:
            ax.text(left[i] + n/2, i, f'{n} ({n/252:.1%})', va='center', ha='center', fontsize=10, color='white', weight='bold')
        elif n >= 9:
            ax.text(left[i] + n/2, i, str(n), va='center', ha='center', fontsize=9)
    left += values[:, j]
ax.set_yticks(y, methods)
ax.invert_yaxis()
ax.set_xlim(0, 252)
ax.set_xticks([0, 63, 126, 189, 252])
ax.set_xlabel('Cases (n = 252 per method)')
ax.spines[['top', 'right', 'left']].set_visible(False)
ax.tick_params(axis='y', length=0)
ax.legend(loc='lower center', bbox_to_anchor=(0.5, 1.01), ncol=4, frameon=False, fontsize=9)
fig.savefig(Path(__file__).with_name('main_outcomes.svg'), metadata={'Date': None})
