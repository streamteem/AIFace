param(
  [switch]$ListVoices,
  [string]$TextFile = "",
  [string]$OutWav = "",
  [string]$Voice = "",
  [int]$Rate = 0
)

$ErrorActionPreference = "Stop"
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8

Add-Type -AssemblyName System.Speech
Add-Type -AssemblyName System.Runtime.WindowsRuntime

Add-Type -TypeDefinition @"
using System;
using System.IO;
using System.Text;

public static class SciFiWavTools {
  public static byte[] WrapPcmAsWav(byte[] pcmBytes, int sampleRate) {
    short channels = 1;
    short bitsPerSample = 16;
    short blockAlign = (short)(channels * (bitsPerSample / 8));
    int byteRate = sampleRate * blockAlign;
    int dataLen = pcmBytes.Length;
    int riffLen = 36 + dataLen;

    using (var ms = new MemoryStream(44 + dataLen))
    using (var bw = new BinaryWriter(ms)) {
      bw.Write(Encoding.ASCII.GetBytes("RIFF"));
      bw.Write(riffLen);
      bw.Write(Encoding.ASCII.GetBytes("WAVE"));
      bw.Write(Encoding.ASCII.GetBytes("fmt "));
      bw.Write(16);
      bw.Write((short)1);
      bw.Write(channels);
      bw.Write(sampleRate);
      bw.Write(byteRate);
      bw.Write(blockAlign);
      bw.Write(bitsPerSample);
      bw.Write(Encoding.ASCII.GetBytes("data"));
      bw.Write(dataLen);
      bw.Write(pcmBytes);
      bw.Flush();
      return ms.ToArray();
    }
  }

  // Smooth 4-point Catmull-Rom cubic upsampler to 44,100 Hz 16-bit mono WAV
  public static byte[] Ensure44100MonoWav(byte[] wavBytes, out int outDurationMs) {
    outDurationMs = 0;
    if (wavBytes == null || wavBytes.Length <= 44) return wavBytes;

    int channels = BitConverter.ToUInt16(wavBytes, 22);
    int srcRate = (int)BitConverter.ToUInt32(wavBytes, 24);
    int bits = BitConverter.ToUInt16(wavBytes, 34);

    // Locate 'data' chunk safely (WinRT WAVs sometimes include extra chunks before 'data')
    int pos = 12;
    int dataOffset = 44;
    int dataBytes = wavBytes.Length - 44;
    while (pos + 8 <= wavBytes.Length) {
      string id = Encoding.ASCII.GetString(wavBytes, pos, 4);
      int sz = BitConverter.ToInt32(wavBytes, pos + 4);
      if (id == "data") {
        dataOffset = pos + 8;
        dataBytes = Math.Max(0, Math.Min(sz, wavBytes.Length - dataOffset));
        break;
      }
      pos += 8 + Math.Max(0, sz) + (sz % 2);
    }

    if (bits != 16 || srcRate <= 0 || dataBytes < 4) {
      int br = (int)BitConverter.ToUInt32(wavBytes, 28);
      if (br > 0) outDurationMs = (int)Math.Round((dataBytes * 1000.0) / br);
      return wavBytes;
    }

    int frameSize = 2 * Math.Max(1, channels);
    int srcSamples = dataBytes / frameSize;
    outDurationMs = (int)Math.Round((srcSamples * 1000.0) / srcRate);

    short[] src = new short[srcSamples];
    for (int i = 0; i < srcSamples; i++) {
      int bOff = dataOffset + i * frameSize;
      if (channels == 1) {
        src[i] = BitConverter.ToInt16(wavBytes, bOff);
      } else {
        int acc = 0;
        for (int c = 0; c < channels; c++) acc += BitConverter.ToInt16(wavBytes, bOff + c * 2);
        src[i] = (short)(acc / channels);
      }
    }

    int dstRate = 44100;
    if (srcRate == dstRate && channels == 1 && dataOffset == 44) {
      return wavBytes;
    }

    int dstSamples = Math.Max(1, (int)Math.Round(srcSamples * ((double)dstRate / srcRate)));
    byte[] dstPcm = new byte[dstSamples * 2];
    double ratio = (double)(srcSamples - 1) / Math.Max(1, dstSamples - 1);

    for (int j = 0; j < dstSamples; j++) {
      double x = j * ratio;
      int i1 = (int)x;
      double t = x - i1;
      int i0 = i1 > 0 ? i1 - 1 : 0;
      int i2 = i1 + 1 < srcSamples ? i1 + 1 : srcSamples - 1;
      int i3 = i1 + 2 < srcSamples ? i1 + 2 : srcSamples - 1;

      double y0 = src[i0], y1 = src[i1], y2 = src[i2], y3 = src[i3];
      double a0 = -0.5 * y0 + 1.5 * y1 - 1.5 * y2 + 0.5 * y3;
      double a1 = y0 - 2.5 * y1 + 2.0 * y2 - 0.5 * y3;
      double a2 = -0.5 * y0 + 0.5 * y2;
      double a3 = y1;

      double val = ((a0 * t + a1) * t + a2) * t + a3;
      if (val > 32767.0) val = 32767.0;
      else if (val < -32768.0) val = -32768.0;
      short s = (short)Math.Round(val);
      dstPcm[j * 2] = (byte)(s & 0xFF);
      dstPcm[j * 2 + 1] = (byte)((s >> 8) & 0xFF);
    }

    return WrapPcmAsWav(dstPcm, dstRate);
  }
}
"@

$winrtAvailable = $false
try {
  $null = [Windows.Media.SpeechSynthesis.SpeechSynthesizer, Windows.Media.SpeechSynthesis, ContentType = WindowsRuntime]
  $null = [Windows.Storage.Streams.DataReader, Windows.Storage.Streams, ContentType = WindowsRuntime]
  $null = [Windows.Media.Core.SpeechCue, Windows.Media.Core, ContentType = WindowsRuntime]
  $winrtAvailable = $true
} catch {
  $winrtAvailable = $false
}

function Await-WinRtTask {
  param($WinRtAsync, [Type]$ResultType)
  $asTaskGeneric = ([System.WindowsRuntimeSystemExtensions].GetMethods() |
    Where-Object {
      $_.Name -eq "AsTask" -and
      $_.GetParameters().Count -eq 1 -and
      $_.GetParameters()[0].ParameterType.Name -eq "IAsyncOperation``1"
    })[0]
  $asTask = $asTaskGeneric.MakeGenericMethod($ResultType)
  $netTask = $asTask.Invoke($null, @($WinRtAsync))
  $netTask.Wait(-1) | Out-Null
  return $netTask.Result
}

function ConvertTo-NaturalSsml {
  param(
    [string]$PlainText,
    [string]$CultureName,
    [int]$ClampedRate
  )
  $lang = if ($CultureName) { $CultureName } else { "en-US" }
  $pct = ($ClampedRate * 6) - 2
  $rateAttr = if ($pct -ge 0) { "+$pct%" } else { "$pct%" }
  $pitchAttr = "-2%"

  $sentences = [regex]::Split($PlainText.Trim(), '(?<=[.!?])\s+')
  $sb = [System.Text.StringBuilder]::new()
  [void]$sb.Append("<speak version=`"1.0`" xmlns=`"http://www.w3.org/2001/10/synthesis`" xml:lang=`"$lang`">")
  [void]$sb.Append("<prosody rate=`"$rateAttr`" pitch=`"$pitchAttr`">")

  for ($idx = 0; $idx -lt $sentences.Count; $idx++) {
    $s = $sentences[$idx].Trim()
    if (-not $s) { continue }
    $clauses = [regex]::Split($s, '\s*(?:--|—|;|:)\s*')
    $escapedClauses = @(
      $clauses |
        Where-Object { $_ -and $_.Trim() } |
        ForEach-Object { [System.Security.SecurityElement]::Escape($_.Trim()) }
    )
    if ($escapedClauses.Count -eq 0) { continue }
    $joined = [string]::Join(' <break time="80ms"/> ', $escapedClauses)
    [void]$sb.Append("<s>$joined</s>")
    if ($idx -lt ($sentences.Count - 1)) {
      [void]$sb.Append("<break time=`"115ms`"/>")
    }
  }

  [void]$sb.Append("</prosody></speak>")
  return $sb.ToString()
}

function Get-PhonemeVisemesForWord {
  param(
    [string]$WordText,
    [int]$StartMs,
    [int]$WordDurMs,
    [int]$NextWordMs
  )
  $letters = ($WordText.ToLowerInvariant() -replace '[^a-z]', '')
  $out = [System.Collections.Generic.List[object]]::new()
  $spanMs = [Math]::Max(55, $WordDurMs)
  if (-not $letters) {
    $out.Add(@{ ms = $StartMs; d = $spanMs; v = 0 })
    return $out
  }

  $phones = [System.Collections.Generic.List[int]]::new()
  $k = 0
  while ($k -lt $letters.Length) {
    $two = if (($k + 2) -le $letters.Length) { $letters.Substring($k, 2) } else { "" }
    $ch = $letters[$k]
    if ($two -eq "sh" -or $two -eq "ch" -or $two -eq "zh") { $phones.Add(16); $k += 2; continue }
    if ($two -eq "th") { $phones.Add(17); $k += 2; continue }
    if ($two -eq "oo" -or $two -eq "ou") { $phones.Add(7); $k += 2; continue }
    if ($two -eq "ee" -or $two -eq "ea") { $phones.Add(6); $k += 2; continue }
    if ($two -eq "oa" -or $two -eq "ow") { $phones.Add(8); $k += 2; continue }
    if ("pbm".IndexOf($ch) -ge 0) { $phones.Add(21); $k++; continue }
    if ("fv".IndexOf($ch) -ge 0) { $phones.Add(18); $k++; continue }
    if ("szc".IndexOf($ch) -ge 0) { $phones.Add(15); $k++; continue }
    if ("tdn".IndexOf($ch) -ge 0) { $phones.Add(19); $k++; continue }
    if ("kgq".IndexOf($ch) -ge 0) { $phones.Add(20); $k++; continue }
    if ($ch -eq 'w' -or $ch -eq 'u') { $phones.Add(7); $k++; continue }
    if ($ch -eq 'r') { $phones.Add(13); $k++; continue }
    if ($ch -eq 'l') { $phones.Add(14); $k++; continue }
    if ($ch -eq 'o') { $phones.Add(8); $k++; continue }
    if ($ch -eq 'a') { $phones.Add(2); $k++; continue }
    if ($ch -eq 'e') { $phones.Add(4); $k++; continue }
    if ($ch -eq 'i' -or $ch -eq 'y') { $phones.Add(6); $k++; continue }
    $phones.Add(12)
    $k++
  }

  $segDur = [double]$spanMs / [Math]::Max(1, $phones.Count)
  for ($p = 0; $p -lt $phones.Count; $p++) {
    $out.Add(@{
      ms = [int][Math]::Round($StartMs + ($p * $segDur))
      d  = [Math]::Max(26, [int][Math]::Round($segDur))
      v  = [int]$phones[$p]
    })
  }
  $endMs = $StartMs + $spanMs
  if ($NextWordMs -gt ($endMs + 35)) {
    $out.Add(@{
      ms = $endMs
      d  = ($NextWordMs - $endMs)
      v  = 0
    })
  }
  return $out
}

function ConvertTo-AlignedWords {
  param(
    [string]$Text,
    [object[]]$Cues,
    [int]$DurationMs
  )
  $tokens = [regex]::Matches($Text, '\S+')
  $n = $tokens.Count
  $result = [System.Collections.Generic.List[object]]::new()
  if ($n -eq 0) { return $result.ToArray() }

  $startMs = New-Object 'int[]' $n
  for ($k = 0; $k -lt $n; $k++) { $startMs[$k] = -1 }

  $cueCount = if ($Cues) { $Cues.Count } else { 0 }
  $ci = 0
  $lookAhead = 4
  for ($k = 0; $k -lt $n -and $ci -lt $cueCount; $k++) {
    $tn = [regex]::Replace($tokens[$k].Value.ToLowerInvariant(), '[^\p{L}\p{N}]', '')
    if (-not $tn) { continue }
    $last = [Math]::Min($cueCount - 1, $ci + $lookAhead)
    for ($c = $ci; $c -le $last; $c++) {
      $cn = [regex]::Replace(([string]$Cues[$c].t).ToLowerInvariant(), '[^\p{L}\p{N}]', '')
      if ($cn -and $cn -eq $tn) {
        $startMs[$k] = [int]$Cues[$c].ms
        $ci = $c + 1
        break
      }
    }
  }

  for ($k = 0; $k -lt $n; $k++) {
    if ($startMs[$k] -ge 0) { continue }
    $p = $k - 1
    while ($p -ge 0 -and $startMs[$p] -lt 0) { $p-- }
    $q = $k + 1
    while ($q -lt $n -and $startMs[$q] -lt 0) { $q++ }
    $pMs = if ($p -ge 0) { $startMs[$p] } else { 0 }
    $qMs = if ($q -lt $n) { $startMs[$q] } else { [Math]::Max($pMs, $DurationMs) }
    $pIdx = if ($p -ge 0) { $p } else { -1 }
    $qIdx = if ($q -lt $n) { $q } else { $n }
    $span = [Math]::Max(1, $qIdx - $pIdx)
    $startMs[$k] = [int][Math]::Round($pMs + (($qMs - $pMs) * ($k - $pIdx) / $span))
  }

  $prev = 0
  for ($k = 0; $k -lt $n; $k++) {
    $m = [Math]::Max($prev, $startMs[$k])
    $prev = $m
    $result.Add(@{
      ms = [int]$m
      i  = [int]$tokens[$k].Index
      l  = [int]$tokens[$k].Length
      t  = [string]$tokens[$k].Value
    })
  }
  return $result.ToArray()
}

$sapiSynth = New-Object System.Speech.Synthesis.SpeechSynthesizer

try {
  $sapiVoices = @(
    $sapiSynth.GetInstalledVoices() |
      Where-Object { $_.Enabled } |
      ForEach-Object {
        @{
          name    = [string]$_.VoiceInfo.Name
          culture = [string]$_.VoiceInfo.Culture.Name
          gender  = [string]$_.VoiceInfo.Gender
          engine  = "sapi"
        }
      }
  )

  $winrtVoiceObjs = @()
  $winrtVoices = @()
  if ($winrtAvailable) {
    $winrtVoiceObjs = @([Windows.Media.SpeechSynthesis.SpeechSynthesizer]::AllVoices)
    # Order flagship OneCore voices first: George, Mark, Susan, Zira, Hazel, David
    $rankMap = @{
      "Microsoft George" = 1
      "Microsoft Mark"   = 2
      "Microsoft Susan"  = 3
      "Microsoft Zira"   = 4
      "Microsoft Hazel"  = 5
      "Microsoft David"  = 6
    }
    $sortedWinRt = $winrtVoiceObjs | Sort-Object {
      $dn = [string]$_.DisplayName
      if ($rankMap.ContainsKey($dn)) { $rankMap[$dn] } else { 50 }
    }
    foreach ($wv in $sortedWinRt) {
      $dispName = [string]$wv.DisplayName
      $alreadyExact = $sapiVoices | Where-Object { $_.name -ieq $dispName } | Select-Object -First 1
      if (-not $alreadyExact) {
        $winrtVoices += @{
          name    = $dispName
          culture = [string]$wv.Language
          gender  = [string]$wv.Gender
          engine  = "onecore"
        }
      }
    }
  }

  $allVoices = @($winrtVoices) + @($sapiVoices)

  if ($ListVoices) {
    Write-Output (ConvertTo-Json -InputObject @{ ok = $true; voices = $allVoices } -Compress -Depth 4)
    exit 0
  }

  if (-not $TextFile -or -not (Test-Path -LiteralPath $TextFile)) {
    throw "Missing or invalid -TextFile path."
  }
  if (-not $OutWav) {
    throw "Missing -OutWav path."
  }

  $text = [System.IO.File]::ReadAllText($TextFile, [System.Text.Encoding]::UTF8).Trim()
  if (-not $text) {
    throw "Input speech text is empty."
  }

  $clampedRate = [Math]::Max(-6, [Math]::Min(6, $Rate))

  $chosenWinRt = $null
  $chosenSapiName = $null

  if ($Voice) {
    if ($Voice -like "*Desktop") {
      $chosenSapiName = ($sapiVoices | Where-Object { $_.name -ieq $Voice } | Select-Object -First 1).name
    }
    if (-not $chosenSapiName -and $winrtAvailable) {
      $chosenWinRt = $winrtVoiceObjs | Where-Object { $_.DisplayName -ieq $Voice } | Select-Object -First 1
      if (-not $chosenWinRt) {
        $clean = ($Voice -replace "\s+Desktop$", "").Trim()
        $chosenWinRt = $winrtVoiceObjs | Where-Object { $_.DisplayName -like "*$clean*" } | Select-Object -First 1
      }
    }
    if (-not $chosenWinRt -and -not $chosenSapiName) {
      $chosenSapiName = ($sapiVoices | Where-Object { $_.name -like "*$Voice*" } | Select-Object -First 1).name
    }
  } else {
    if ($winrtAvailable -and $winrtVoiceObjs.Count -gt 0) {
      foreach ($pref in @("Microsoft George", "Microsoft Mark", "Microsoft Zira", "Microsoft Susan")) {
        $hit = $winrtVoiceObjs | Where-Object { $_.DisplayName -ieq $pref } | Select-Object -First 1
        if ($hit) { $chosenWinRt = $hit; break }
      }
    }
  }

  if ($chosenWinRt) {
    $ws = New-Object Windows.Media.SpeechSynthesis.SpeechSynthesizer
    try {
      $ws.Voice = $chosenWinRt
      $ws.Options.IncludeWordBoundaryMetadata = $true
      $ws.Options.IncludeSentenceBoundaryMetadata = $true
      $ssml = ConvertTo-NaturalSsml -PlainText $text -CultureName $chosenWinRt.Language -ClampedRate $clampedRate
      try {
        $stream = Await-WinRtTask ($ws.SynthesizeSsmlToStreamAsync($ssml)) ([Windows.Media.SpeechSynthesis.SpeechSynthesisStream])
      } catch {
        $stream = Await-WinRtTask ($ws.SynthesizeTextToStreamAsync($text)) ([Windows.Media.SpeechSynthesis.SpeechSynthesisStream])
      }
      try {
        $size = [uint32]$stream.Size
        $reader = New-Object Windows.Storage.Streams.DataReader($stream.GetInputStreamAt(0))
        try {
          $null = Await-WinRtTask ($reader.LoadAsync($size)) ([uint32])
          $rawWavBytes = New-Object byte[] $size
          $reader.ReadBytes($rawWavBytes)
        } finally {
          $reader.Dispose()
        }

        $durationMs = 0
        $bytes = [SciFiWavTools]::Ensure44100MonoWav($rawWavBytes, [ref]$durationMs)

        # Read real acoustic word cues from TimedMetadataTracks
        $rawCues = [System.Collections.Generic.List[object]]::new()
        $speechTracks = @($stream.TimedMetadataTracks | Where-Object {
          $_.TimedMetadataKind -eq [Windows.Media.Core.TimedMetadataKind]::Speech
        })
        $wordTracks = @($speechTracks | Where-Object { [string]$_.Id -eq "SpeechWord" })
        $haveWordTrack = ($wordTracks.Count -gt 0)
        if (-not $haveWordTrack) { $wordTracks = $speechTracks }
        foreach ($track in $wordTracks) {
          foreach ($cue in $track.Cues) {
            $sc = $cue -as [Windows.Media.Core.SpeechCue]
            if ($sc -and $sc.Text -and $sc.Text.Trim()) {
              if (-not $haveWordTrack -and $sc.Text.Trim() -match '\s') { continue }
              $rawCues.Add(@{
                ms  = [int]$sc.StartTime.TotalMilliseconds
                dur = [Math]::Max(55, [int]$sc.Duration.TotalMilliseconds)
                t   = [string]$sc.Text.Trim()
              })
            }
          }
        }

        $words = [System.Collections.Generic.List[object]]::new()
        $visemes = [System.Collections.Generic.List[object]]::new()

        if ($rawCues.Count -gt 0) {
          $words = ConvertTo-AlignedWords -Text $text -Cues $rawCues.ToArray() -DurationMs $durationMs
          for ($cIdx = 0; $cIdx -lt $rawCues.Count; $cIdx++) {
            $rc = $rawCues[$cIdx]
            $wt = [string]$rc.t
            $nextMs = if (($cIdx + 1) -lt $rawCues.Count) { [int]$rawCues[$cIdx + 1].ms } else { $durationMs }
            $wVis = Get-PhonemeVisemesForWord -WordText $wt -StartMs ([int]$rc.ms) -WordDurMs ([int]$rc.dur) -NextWordMs $nextMs
            foreach ($vItem in $wVis) { $visemes.Add($vItem) }
          }
        } else {
          $tokenMatches = [regex]::Matches($text, '\S+')
          for ($wIdx = 0; $wIdx -lt $tokenMatches.Count; $wIdx++) {
            $tm = $tokenMatches[$wIdx]
            $wMs = [int][Math]::Round(($wIdx / [Math]::Max(1.0, [double]$tokenMatches.Count)) * [Math]::Max(400, $durationMs - 120))
            $nextMs = [int][Math]::Round((($wIdx + 1) / [Math]::Max(1.0, [double]$tokenMatches.Count)) * [Math]::Max(400, $durationMs - 80))
            $words.Add(@{ ms = $wMs; i = [int]$tm.Index; l = [int]$tm.Length; t = [string]$tm.Value })
            $wVis = Get-PhonemeVisemesForWord -WordText $tm.Value -StartMs $wMs -WordDurMs ([Math]::Max(70, $nextMs - $wMs - 25)) -NextWordMs $nextMs
            foreach ($vItem in $wVis) { $visemes.Add($vItem) }
          }
        }
        $visemes.Add(@{ ms = [Math]::Max(0, $durationMs - 50); d = 80; v = 0 })
      } finally {
        $stream.Dispose()
      }

      $outDir = [System.IO.Path]::GetDirectoryName($OutWav)
      if ($outDir -and -not (Test-Path -LiteralPath $outDir)) {
        New-Item -ItemType Directory -Force -Path $outDir | Out-Null
      }
      [System.IO.File]::WriteAllBytes($OutWav, $bytes)

      $result = @{
        ok         = $true
        voice      = [string]$chosenWinRt.DisplayName
        engine     = "onecore"
        rate       = $clampedRate
        sampleRate = 44100
        durationMs = $durationMs
        wavBytes   = $bytes.Length
        visemes    = $visemes.ToArray()
        words      = @($words)
      }
      Write-Output (ConvertTo-Json -InputObject $result -Compress -Depth 5)
      exit 0
    } finally {
      $ws.Dispose()
    }
  }

  # SAPI5 44.1 kHz + SSML path
  if ($chosenSapiName) {
    $sapiSynth.SelectVoice($chosenSapiName)
  }
  $sapiSynth.Rate = 0

  $visemes = [System.Collections.Generic.List[object]]::new()
  $rawWords = [System.Collections.Generic.List[object]]::new()

  $sapiSynth.add_VisemeReached({
    param($src, $e)
    $visemes.Add(@{
      ms = [int]$e.AudioPosition.TotalMilliseconds
      d  = [int]$e.Duration.TotalMilliseconds
      v  = [int]$e.Viseme
    })
  })

  $sapiSynth.add_SpeakProgress({
    param($src, $e)
    $rawWords.Add(@{
      ms = [int]$e.AudioPosition.TotalMilliseconds
      t  = [string]$e.Text
    })
  })

  $sampleRate = 44100
  $fmt = New-Object System.Speech.AudioFormat.SpeechAudioFormatInfo(
    $sampleRate,
    [System.Speech.AudioFormat.AudioBitsPerSample]::Sixteen,
    [System.Speech.AudioFormat.AudioChannel]::Mono
  )
  $ssml = ConvertTo-NaturalSsml -PlainText $text -CultureName $sapiSynth.Voice.Culture.Name -ClampedRate $clampedRate

  $pcmMem = New-Object System.IO.MemoryStream
  try {
    $sapiSynth.SetOutputToAudioStream($pcmMem, $fmt)
    $sapiSynth.SpeakSsml($ssml)
    $sapiSynth.SetOutputToNull()
    $pcmBytes = $pcmMem.ToArray()
  } finally {
    $pcmMem.Dispose()
  }

  $bytes = [SciFiWavTools]::WrapPcmAsWav($pcmBytes, $sampleRate)

  $outDir = [System.IO.Path]::GetDirectoryName($OutWav)
  if ($outDir -and -not (Test-Path -LiteralPath $outDir)) {
    New-Item -ItemType Directory -Force -Path $outDir | Out-Null
  }
  [System.IO.File]::WriteAllBytes($OutWav, $bytes)

  $byteRate = $sampleRate * 2.0
  $durationMs = [int][Math]::Round(($pcmBytes.Length * 1000.0) / $byteRate)
  if ($durationMs -le 0 -and $visemes.Count -gt 0) {
    $last = $visemes[$visemes.Count - 1]
    $durationMs = [int]($last.ms + $last.d)
  }

  $words = ConvertTo-AlignedWords -Text $text -Cues $rawWords.ToArray() -DurationMs $durationMs

  $result = @{
    ok         = $true
    voice      = [string]$sapiSynth.Voice.Name
    engine     = "sapi"
    rate       = $clampedRate
    sampleRate = $sampleRate
    durationMs = $durationMs
    wavBytes   = $bytes.Length
    visemes    = $visemes.ToArray()
    words      = @($words)
  }
  Write-Output (ConvertTo-Json -InputObject $result -Compress -Depth 5)
} catch {
  $errObj = @{
    ok    = $false
    error = $_.Exception.Message
  }
  Write-Output (ConvertTo-Json -InputObject $errObj -Compress)
  exit 1
} finally {
  $sapiSynth.Dispose()
}
