using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Text;
using System.Web.Script.Serialization;

internal static class MediaMergeHost
{
    private static readonly JavaScriptSerializer Json = new JavaScriptSerializer();

    private static void Main()
    {
        try
        {
            var request = ReadMessage();
            var path = DownloadVideo(request);
            WriteMessage(new Dictionary<string, object> { { "ok", true }, { "path", path } });
        }
        catch (Exception error)
        {
            WriteMessage(new Dictionary<string, object> { { "ok", false }, { "error", error.Message } });
        }
    }

    private static Dictionary<string, string> ReadMessage()
    {
        var input = Console.OpenStandardInput();
        var lengthBytes = new byte[4];
        if (input.Read(lengthBytes, 0, 4) != 4) throw new InvalidDataException("未收到扩展请求");
        var length = BitConverter.ToInt32(lengthBytes, 0);
        if (length < 1 || length > 1024 * 1024) throw new InvalidDataException("请求长度无效");
        var body = new byte[length];
        var received = 0;
        while (received < length)
        {
            var count = input.Read(body, received, length - received);
            if (count == 0) throw new EndOfStreamException("请求不完整");
            received += count;
        }
        return Json.Deserialize<Dictionary<string, string>>(Encoding.UTF8.GetString(body));
    }

    private static string DownloadVideo(Dictionary<string, string> request)
    {
        var streamUrl = RequireHttpUrl(request, "streamUrl");
        if (new Uri(streamUrl).Host != "libtv-res.liblib.art")
            throw new InvalidDataException("仅支持 LibTV 视频流");
        var audioUrl = request.ContainsKey("audioUrl") ? RequireHttpUrl(request, "audioUrl") : null;
        if (audioUrl != null && new Uri(audioUrl).Host != "libtv-res.liblib.art")
            throw new InvalidDataException("仅支持 LibTV 音轨");
        var downloads = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.UserProfile), "Downloads");
        Directory.CreateDirectory(downloads);
        var path = Path.Combine(downloads, "LibTV-" + DateTime.Now.ToString("yyyyMMdd-HHmmss") +
            "-" + Guid.NewGuid().ToString("N").Substring(0, 8) + ".mp4");
        var arguments = BuildArguments(streamUrl, audioUrl, path);
        var process = new Process();
        process.StartInfo = new ProcessStartInfo(FindTool("ffmpeg"), arguments) {
            UseShellExecute = false, CreateNoWindow = true, RedirectStandardError = true
        };
        process.Start();
        var errors = process.StandardError.ReadToEnd();
        process.WaitForExit();
        if (process.ExitCode != 0) throw new InvalidOperationException("FFmpeg 合并失败：" + errors.Trim());
        EnsureAudio(path);
        return path;
    }

    private static string BuildArguments(string streamUrl, string audioUrl, string path)
    {
        var input = "-referer " + Quote("https://www.liblib.tv/") + " -i " + Quote(streamUrl);
        if (audioUrl != null)
            input += " -referer " + Quote("https://www.liblib.tv/") + " -i " + Quote(audioUrl) +
                " -map 0:v:0 -map 1:a:0";
        return "-nostdin -y -loglevel error " + input + " -c copy " + Quote(path);
    }

    private static void EnsureAudio(string path)
    {
        var process = new Process();
        process.StartInfo = new ProcessStartInfo(FindTool("ffprobe"), "-v error -select_streams a:0 " +
            "-show_entries stream=codec_name -of default=noprint_wrappers=1:nokey=1 " + Quote(path)) {
            UseShellExecute = false, CreateNoWindow = true, RedirectStandardOutput = true
        };
        process.Start();
        var codec = process.StandardOutput.ReadToEnd();
        process.WaitForExit();
        if (process.ExitCode != 0 || String.IsNullOrWhiteSpace(codec))
            throw new InvalidOperationException("源视频没有可用音轨；文件已保存到 " + path);
    }

    private static string FindTool(string name)
    {
        var bundled = Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "ffmpeg", "bin", name + ".exe");
        return File.Exists(bundled) ? bundled : name;
    }

    private static string RequireHttpUrl(Dictionary<string, string> request, string key)
    {
        string value;
        Uri address;
        if (!request.TryGetValue(key, out value) || !Uri.TryCreate(value, UriKind.Absolute, out address) ||
            (address.Scheme != "http" && address.Scheme != "https"))
            throw new InvalidDataException(key + " 不是有效的网址");
        return address.AbsoluteUri;
    }

    private static string Quote(string value)
    {
        return "\"" + value.Replace("\"", "\\\"") + "\"";
    }

    private static void WriteMessage(Dictionary<string, object> response)
    {
        var body = Encoding.UTF8.GetBytes(Json.Serialize(response));
        var output = Console.OpenStandardOutput();
        var length = BitConverter.GetBytes(body.Length);
        output.Write(length, 0, length.Length);
        output.Write(body, 0, body.Length);
        output.Flush();
    }
}

