# Start a long cell. Walk away. Hear when it is done.

![JupyterLab with a notebook open, and the sentence the voice says](https://raw.githubusercontent.com/kantiai/kanti-tts-jupyterlab/main/preview.png)

```sh
pip install kanti-tts-jupyterlab
```

Reload JupyterLab. That is all. The next cell that takes 20 seconds or more ends with a voice: "Your cell is done after 2 minutes and 5 seconds." If it broke, the voice says which error it was.

**[Hear the voice first](https://kantiai.com/?utm_source=labextensions&utm_medium=listing)**: type any sentence and listen in your browser.

## It also reads to you

Press the voice button in the notebook toolbar, or Alt K.

| You are on | You hear |
|---|---|
| A text cell | The text |
| A code cell | What the code printed, or the error |
| Selected words | Only those words |

Press again to stop.

## Good to know

- The voice is a 262 KB file that runs in the browser page. No account, no key, and your notebook text goes nowhere.
- It works with every kernel, also on a remote server: the sound is made on your side.
- JupyterLab 4 and Notebook 7. English.
- Settings, "Kanti voice": how long a long cell is, and turning the message off.
- A browser plays sound only after your first click on the page.

Prefer to type `%%say` in a cell? That is [`kanti-tts-jupyter`](https://pypi.org/project/kanti-tts-jupyter/).

## How it is tested

Every change runs in the real JupyterLab (4.0 and the newest) in Chromium and Firefox: [test/in_jupyterlab.py](https://github.com/kantiai/kanti-tts-jupyterlab/blob/main/test/in_jupyterlab.py).

## Licence

Code and voice are Apache-2.0. Made by [Kanti AI](https://kantiai.com/?utm_source=labextensions&utm_medium=listing). The pronunciation list has its own notice in `CMUDICT-LICENSE`.
